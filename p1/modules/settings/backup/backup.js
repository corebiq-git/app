import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-functions.js';
import { normalizeDateKey } from '../../../js/date-utils.js';
import { normalizePatientName } from '../../../js/patient-search.mjs';
import { auth, db, app } from '../../../js/firebase-config.js'; 
        import { advanceDocumentIdCounter, DOCUMENT_ID_CONFIG } from '../../../js/document-ids.js';
        import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js";
        import { collection, query, where, getDocs, getDoc, doc, documentId, orderBy, limit, startAfter, runTransaction, Timestamp } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";

        const MODULE_CSV_CONFIG = Object.freeze({
            appointments: { label: 'Appointments', prefix: 'APT', idField: 'id', dedicatedImport: true, fields: ['mobile', 'name', 'age', 'gender', 'category', 'location', 'patientNotes', 'branch', 'date', 'time', 'previousDate', 'previousTime', 'duration', 'sessionsPerDay', 'therapist', 'status', 'fee', 'advance', 'prevDues', 'notes', 'paymentMode', 'paymentReference', 'paymentRemarks'] },
            booking_requests: { label: 'Booking Requests', prefix: 'BKR', fields: ['branch', 'date', 'time', 'name', 'mobile', 'status', 'createdAt'] },
            branches: { label: 'Branches', prefix: 'BRN', fields: ['name', 'address', 'location', 'mobile', 'phone', 'email', 'status'] },
            daily_attendance: { label: 'Attendance', prefix: 'ATT', idField: 'id', fields: ['date', 'empId', 'empName', 'empType', 'branch', 'status', 'notes', 'createdAt', 'updatedAt'] },
            estimates: { label: 'Estimates', prefix: 'EST', fields: ['name', 'mobile', 'date', 'branch', 'description', 'fee', 'advance', 'balance', 'createdAt'] },
            leave_requests: { label: 'Leave Requests', prefix: 'LVR', fields: ['date', 'empId', 'empName', 'empType', 'branch', 'reason', 'status', 'createdAt'] },
            ledger_categories: { label: 'Ledger Categories', prefix: 'LCT', fields: ['name', 'type', 'branch'] },
        ledgers: { label: 'Ledgers', prefix: 'LDG', fields: ['ledgerNo', 'name', 'group', 'subgroup', 'category', 'opType', 'opAmt', 'otherInfo', 'createdAt', 'updatedAt'] },
            patients: { label: 'Patients', prefix: 'PAT', idField: 'patientId', fields: ['patientId', 'name', 'mobile', 'age', 'gender', 'category', 'branch', 'address', 'location', 'notes', 'createdAt'] },
            staff: { label: 'Staff', prefix: 'STA', idField: 'empId', fields: ['empId', 'name', 'mobile', 'email', 'role', 'branch', 'contact', 'createdAt', 'updatedAt'] },
            therapists: { label: 'Therapists', prefix: 'THE', idField: 'therapistId', fields: ['therapistId', 'name', 'specialisation', 'branch', 'contact', 'mobile', 'createdAt', 'updatedAt'] },
            transactions: { label: 'Transactions', prefix: 'TRA', idField: 'txnId', fields: ['txnId', 'date', 'dateKey', 'type', 'branch', 'mobile', 'name', 'mode', 'ref', 'cashIn', 'cashOut', 'notes', 'createdAt', 'updatedAt'] }
        });

        // --- AUTH GATEKEEPER ---
        onAuthStateChanged(auth, (user) => {
            if (!user) {
                document.getElementById('export-module').innerHTML = `
                    <div style="text-align: center; padding: 60px 20px; background: #FEF2F2; border-radius: 16px; border: 1px solid #FCA5A5; margin-top: 20px;">
                        <span class="material-symbols-rounded" style="font-size: var(--font-size-48px); color: #EF4444; margin-bottom: 12px;">gpp_bad</span>
                        <h2 style="color: #991B1B; margin-bottom: 8px;">Access Denied</h2>
                        <p style="color: #7F1D1D; font-size: var(--font-button);">You must be logged into the administrative dashboard to view this module.</p>
                    </div>
                `;
                return; 
            }

            // Show full backup option only for admins
            if (window.currentUser && window.currentUser.role === 'admin') {
                document.getElementById('admin-backup-card').style.display = 'block';
                document.getElementById('admin-import-card').style.display = 'block';
                document.getElementById('admin-module-import-card').style.display = 'block';
                initializeDemoLoader();
                initializeSystemAudit();
            }
        });

        // --- CSV GENERATOR HELPER ---
        function convertToCSV(objArray) {
            if (!objArray || objArray.length === 0) return '';
            const array = typeof objArray !== 'object' ? JSON.parse(objArray) : objArray;
            let str = '';
            
            // Extract all unique keys across all objects to form headers
            let headersSet = new Set();
            array.forEach(item => {
                Object.keys(item).forEach(key => headersSet.add(key));
            });
            const headers = Array.from(headersSet);
            str += headers.join(',') + '\r\n';

            // Extract values
            for (let i = 0; i < array.length; i++) {
                let line = '';
                for (let index in headers) {
                    if (line !== '') line += ',';
                    let key = headers[index];
                    let val = array[i][key];
                    
                    if(val === null || val === undefined) val = '';
                    else if (typeof val === 'object') {
                        // Handle Firestore Timestamps
                        if (val.seconds) {
                            val = new Date(val.seconds * 1000).toLocaleString();
                        } else {
                            val = JSON.stringify(val);
                        }
                    }
                    
                    val = String(val);
                    if (/^\s*[=+\-@]/.test(val)) val = `'${val}`;
                    val = val.replace(/"/g, '""');
                    line += '"' + val + '"';
                }
                str += line + '\r\n';
            }
            return str;
        }

        function convertBackupRecordsToCSV(records) {
            const headers = [...new Set(records.flatMap(record => Object.keys(record)))].sort((a, b) => {
                if (a === 'id') return -1;
                if (b === 'id') return 1;
                return a.localeCompare(b);
            });
            if (!headers.includes('id')) headers.unshift('id');

            const normalizeNestedValue = value => {
                if (value instanceof Date) return value.toISOString();
                if (value && typeof value.toDate === 'function') return value.toDate().toISOString();
                if (Array.isArray(value)) return value.map(normalizeNestedValue);
                if (value && typeof value === 'object') {
                    return Object.fromEntries(
                        Object.entries(value).map(([key, nestedValue]) => [key, normalizeNestedValue(nestedValue)])
                    );
                }
                return value;
            };
            const cellValue = value => {
                if (value === null || value === undefined) return '';
                if (value instanceof Date) return value.toISOString();
                if (value && typeof value.toDate === 'function') return value.toDate().toISOString();
                if (typeof value === 'object') {
                    return JSON.stringify(normalizeNestedValue(value));
                }
                if (typeof value === 'string' && (/^\s*[=+\-@]/.test(value) || /^'\s*[=+\-@]/.test(value))) {
                    return `'${value}`;
                }
                return String(value);
            };
            const quote = value => `"${cellValue(value).replace(/"/g, '""')}"`;
            const rows = [
                headers.map(quote).join(','),
                ...records.map(record => headers.map(header => quote(record[header])).join(','))
            ];
            return `\uFEFF${rows.join('\r\n')}\r\n`;
        }

        function downloadFile(content, fileName, mimeType) {
            const blob = new Blob([content], { type: mimeType });
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.style.display = 'none';
            a.href = url;
            a.download = fileName;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            window.setTimeout(() => window.URL.revokeObjectURL(url), 60000);
        }

        function selectedModuleCsvConfig() {
            const collectionName = document.getElementById('exportModule').value;
            const config = MODULE_CSV_CONFIG[collectionName];
            if (!config) throw new Error('Select a supported data module first.');
            return { collectionName, config };
        }

        function moduleCsvDelimiter(text) {
            const firstLine = String(text).split(/\r?\n/, 1)[0];
            return (firstLine.match(/\t/g) || []).length > (firstLine.match(/,/g) || []).length ? '\t' : ',';
        }

        function moduleCsvValue(field, value) {
            value = String(value ?? '');
            if (value === '') return '';
            if (/^(date|previousDate|startDate|endDate|dueDate)$/i.test(field)) {
                const match = value.match(/^(\d{2})-(\d{2})-(\d{4})$/);
                if (match) return `${match[3]}-${match[2]}-${match[1]}`;
            }
            if (/^(true|false)$/i.test(value)) return value.toLowerCase() === 'true';
            if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) {
                return restoreCsvValue(value);
            }
            if ((value.startsWith('{') && value.endsWith('}')) || (value.startsWith('[') && value.endsWith(']'))) {
                return restoreCsvValue(value, value.startsWith('[') ? 'array' : 'object');
            }
            if (/^(fee|advance|balance|prevDues|age|sessionsPerDay|salary|amount|quantity|qty|rate|tax|total|subtotal|duration|count)$/i.test(field)
                && /^-?(?:\d+\.?\d*|\.\d+)$/.test(value)) {
                return restoreCsvValue(value, 'number');
            }
            return restoreCsvValue(value, 'string');
        }

        function nextModuleCsvId(config, records) {
            const idPattern = new RegExp(`^${config.prefix}-(\\d{4,})$`);
            return records.reduce((next, record) => {
                const match = String(record.id || '').match(idPattern);
                return match ? Math.max(next, Number(match[1]) + 1) : next;
            }, 1);
        }

        function moduleSampleValue(field, collectionName) {
            const today = new Date().toISOString().slice(0, 10);
            const values = {
                date: today,
                dateKey: today,
                startDate: today,
                endDate: today,
                dueDate: today,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
                time: '09:00',
                checkIn: '09:00',
                checkOut: '17:00',
                mobile: '9999999999',
                phone: '9999999999',
                branch: 'Mahe',
                status: collectionName === 'transactions' ? 'Recorded' : 'Pending',
                name: collectionName === 'staff' ? 'Sample Staff Member' : collectionName === 'therapists' ? 'Sample Therapist' : 'Sample Patient',
                empName: 'Sample Staff Member',
                employeeName: 'Sample Staff Member',
                customerName: 'Sample Patient',
                gender: 'Female',
                category: 'General',
                type: collectionName === 'transactions' ? 'Income' : 'Sample Type',
                empType: 'staff',
                mode: 'Cash',
                role: 'Therapist',
                reason: 'Sample leave request',
                description: 'Sample record for preview only',
                notes: 'Sample record for preview only',
                patientNotes: 'Sample record for preview only',
                address: 'Mahe',
                location: 'Mahe',
                fee: '500',
                advance: '100',
                balance: '400',
                cashIn: collectionName === 'transactions' ? '500' : '0',
                cashOut: '0',
                age: '30',
                sessionsPerDay: '1',
                duration: '30',
                salary: '0',
                amount: '500',
                opAmt: '0',
                prevDues: '0',
                count: '1'
            };
            return Object.hasOwn(values, field) ? values[field] : '';
        }

        window.downloadModuleSampleCSV = function() {
            try {
                const { collectionName, config } = selectedModuleCsvConfig();
                const record = Object.fromEntries(config.fields.map(field => [field, moduleSampleValue(field, collectionName)]));
                record.id = `${config.prefix}-0001`;
                if (config.idField && config.idField !== 'id') record[config.idField] = record.id;
                downloadFile(
                    convertBackupRecordsToCSV([record]),
                    `COREBIQ_${collectionName.toUpperCase()}_SAMPLE.csv`,
                    'text/csv;charset=utf-8;'
                );
            } catch (error) {
                alert(error.message);
            }
        };

        window.downloadAllModuleSampleCSVs = function() {
            try {
                const files = Object.entries(MODULE_CSV_CONFIG).map(([collectionName, config]) => {
                    const record = Object.fromEntries(config.fields.map(field => [field, moduleSampleValue(field, collectionName)]));
                    record.id = `${config.prefix}-0001`;
                    if (config.idField && config.idField !== 'id') record[config.idField] = record.id;
                    return {
                        name: `${collectionName}.csv`,
                        content: convertBackupRecordsToCSV([record])
                    };
                });
                files.push({
                    name: 'README.txt',
                    content: 'COREBIQ module sample data\r\n\r\nThis archive contains one fictional CSV example for each supported module. The sample rows are for format and form review only and are not written to Firebase. Importing a sample CSV will create records if its ID is unused. Do not import these examples into production. Branch, transaction, ledger, and appointment data require their dedicated workflows.\r\n'
                });
                downloadFile(
                    createZipBlob(files),
                    'COREBIQ_ALL_MODULE_SAMPLES.zip',
                    'application/zip'
                );
            } catch (error) {
                alert(error.message);
            }
        };

        let moduleImportReport = [];
        window.downloadModuleImportReport = function() {
            if (!moduleImportReport.length) return;
            downloadFile(
                convertToCSV(moduleImportReport),
                `COREBIQ_MODULE_IMPORT_REPORT_${new Date().toISOString().slice(0, 10)}.csv`,
                'text/csv;charset=utf-8;'
            );
        };

        window.importModuleCSV = async function() {
            const button = document.getElementById('moduleImportBtn');
            const fileInput = document.getElementById('moduleImportFile');
            const reportButton = document.getElementById('moduleImportReportBtn');
            const status = document.getElementById('moduleImportStatus');
            if (window.currentUser?.role !== 'admin') {
                alert('Only an administrator can import module CSV files.');
                return;
            }
            const file = fileInput.files?.[0];
            if (!file) {
                alert('Select a module CSV file first.');
                return;
            }

            let collectionName;
            let config;
            let added = 0;
            let skipped = 0;
            moduleImportReport = [];
            reportButton.hidden = true;
            try {
                ({ collectionName, config } = selectedModuleCsvConfig());
                if (['branches','transactions','ledgers','ledger_categories'].includes(collectionName)) throw new Error('Use the dedicated module workflow to preserve licence limits and financial links.');
                if (config.dedicatedImport) {
                    throw new Error('Import appointments from Appointments → More Actions → Import CSV so linked patient and transaction records are handled correctly.');
                }
                if (!await (window.careConfirm ?? window.confirm.bind(window))(`Import this ${config.label} CSV? Existing records will not be overwritten.`)) return;
                button.disabled = true;
                fileInput.disabled = true;
                status.textContent = 'Validating CSV...';

                const text = await file.text();
                const rows = parseCsv(text, moduleCsvDelimiter(text), false);
                if (!rows.length) throw new Error('The CSV contains no data rows.');
                const existingRecords = await getAllCollectionDocuments(collectionName);
                let nextNumber = nextModuleCsvId(config, existingRecords);
                const seenIds = new Set();
                const records = [];
                const idPattern = new RegExp(`^${config.prefix}-\\d{4,}$`);

                rows.forEach((row, index) => {
                    let id = Object.entries(row).find(([field]) => field.trim().toLowerCase() === 'id')?.[1]?.trim() || '';
                    if (!id) {
                        id = `${config.prefix}-${String(nextNumber).padStart(4, '0')}`;
                        nextNumber += 1;
                    } else if (!idPattern.test(id)) {
                        moduleImportReport.push({ collection: collectionName, id, row: index + 2, reason: `ID must use ${config.prefix}-0001 format` });
                        skipped += 1;
                        return;
                    } else {
                        nextNumber = Math.max(nextNumber, Number(id.slice(config.prefix.length + 1)) + 1);
                    }
                    if (seenIds.has(id)) {
                        moduleImportReport.push({ collection: collectionName, id, row: index + 2, reason: 'duplicate ID in CSV' });
                        skipped += 1;
                        return;
                    }
                    seenIds.add(id);
                    const data = {};
                    for (const [field, value] of Object.entries(row)) {
                        const trimmedField = field.trim();
                        if (trimmedField.toLowerCase() === 'id') continue;
                        data[trimmedField] = moduleCsvValue(trimmedField, value);
                    }
                    if (config.idField) {
                        data.id = id;
                        if (config.idField !== 'id') data[config.idField] = id;
                    }
                    if (collectionName === "patients" && typeof data.name === "string") data.nameSearch = normalizePatientName(data.name);
                    records.push({ id, data });
                });

                let completed = 0;
                const idConfig = DOCUMENT_ID_CONFIG.find(item => item.collection === collectionName);
                let counterBeforeImport = null;
                const importedSequenceValues = idConfig?.sourceField
                    ? records.map(record => record.data[idConfig.sourceField])
                    : config.idField
                        ? records.map(record => record.id)
                        : [];
                if (idConfig && importedSequenceValues.length) {
                    counterBeforeImport = await advanceDocumentIdCounter(
                        db, collectionName, idConfig.prefix, importedSequenceValues, true
                    );
                }
                for (const chunk of chunkImportRecords(records)) {
                    const createdIds = await runTransaction(db, async transaction => {
                        const references = chunk.map(record => backupDocumentReference(collectionName, record.id));
                        const snapshots = [];
                        for (const reference of references) snapshots.push(await transaction.get(reference));
                        const created = [];
                        snapshots.forEach((snapshot, index) => {
                            if (snapshot.exists()) return;
                            const sequenceValue = idConfig?.sourceField
                                ? chunk[index].data[idConfig.sourceField]
                                : chunk[index].id;
                            const sequenceNumber = idConfig && importedSequenceNumber(collectionName, idConfig.prefix, sequenceValue);
                            if (counterBeforeImport !== null && sequenceNumber !== null && sequenceNumber <= counterBeforeImport) {
                                throw new Error(`Cannot import unused ${collectionName} ID ${sequenceValue}: it was already reserved. Existing records are skipped; use a new, higher ID.`);
                            }
                            transaction.set(references[index], chunk[index].data);
                            created.push(chunk[index].id);
                        });
                        return created;
                    });
                    const createdSet = new Set(createdIds);
                    added += createdIds.length;
                    chunk.forEach(record => {
                        if (!createdSet.has(record.id)) {
                            skipped += 1;
                            moduleImportReport.push({
                                collection: collectionName,
                                id: record.id,
                                reason: 'document ID already exists'
                            });
                        }
                    });
                    completed += chunk.length;
                    status.textContent = `Imported ${completed.toLocaleString()} of ${records.length.toLocaleString()} rows...`;
                }

                reportButton.hidden = moduleImportReport.length === 0;
                status.textContent = `Import complete. Added ${added.toLocaleString()} records; skipped ${skipped.toLocaleString()}.`;
                alert(status.textContent);
            } catch (error) {
                console.error('Module CSV import failed:', error);
                reportButton.hidden = moduleImportReport.length === 0;
                status.textContent = `Import stopped after adding ${added.toLocaleString()} records and skipping ${skipped.toLocaleString()}. ${error.message}`;
                alert(status.textContent);
            } finally {
                button.disabled = false;
                fileInput.disabled = false;
                fileInput.value = '';
            }
        };

        function createZipBlob(files) {
            const encoder = new TextEncoder();
            const crcTable = new Uint32Array(256);
            for (let index = 0; index < crcTable.length; index += 1) {
                let value = index;
                for (let bit = 0; bit < 8; bit += 1) {
                    value = value & 1 ? 0xEDB88320 ^ (value >>> 1) : value >>> 1;
                }
                crcTable[index] = value >>> 0;
            }

            const crc32 = bytes => {
                let crc = 0xFFFFFFFF;
                for (const byte of bytes) {
                    crc = crcTable[(crc ^ byte) & 0xFF] ^ (crc >>> 8);
                }
                return (crc ^ 0xFFFFFFFF) >>> 0;
            };
            const write16 = (view, offset, value) => view.setUint16(offset, value, true);
            const write32 = (view, offset, value) => view.setUint32(offset, value >>> 0, true);
            const now = new Date();
            const zipTime = (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2);
            const zipDate = ((Math.max(1980, now.getFullYear()) - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
            const localParts = [];
            const centralParts = [];
            let localSize = 0;
            let centralSize = 0;

            files.forEach(file => {
                const name = encoder.encode(file.name);
                const data = encoder.encode(file.content);
                if (name.length > 0xFFFF || data.length > 0xFFFFFFFF || localSize > 0xFFFFFFFF) {
                    throw new Error('The ZIP backup exceeds the supported ZIP archive size.');
                }
                const checksum = crc32(data);
                const localHeader = new Uint8Array(30);
                const localView = new DataView(localHeader.buffer);
                write32(localView, 0, 0x04034B50);
                write16(localView, 4, 20);
                write16(localView, 6, 0x0800);
                write16(localView, 8, 0);
                write16(localView, 10, zipTime);
                write16(localView, 12, zipDate);
                write32(localView, 14, checksum);
                write32(localView, 18, data.length);
                write32(localView, 22, data.length);
                write16(localView, 26, name.length);
                write16(localView, 28, 0);
                localParts.push(localHeader, name, data);

                const centralHeader = new Uint8Array(46);
                const centralView = new DataView(centralHeader.buffer);
                write32(centralView, 0, 0x02014B50);
                write16(centralView, 4, 20);
                write16(centralView, 6, 20);
                write16(centralView, 8, 0x0800);
                write16(centralView, 10, 0);
                write16(centralView, 12, zipTime);
                write16(centralView, 14, zipDate);
                write32(centralView, 16, checksum);
                write32(centralView, 20, data.length);
                write32(centralView, 24, data.length);
                write16(centralView, 28, name.length);
                write16(centralView, 30, 0);
                write16(centralView, 32, 0);
                write16(centralView, 34, 0);
                write16(centralView, 36, 0);
                write32(centralView, 38, 0);
                write32(centralView, 42, localSize);
                centralParts.push(centralHeader, name);

                localSize += localHeader.length + name.length + data.length;
                centralSize += centralHeader.length + name.length;
            });

            if (files.length > 0xFFFF || localSize > 0xFFFFFFFF || centralSize > 0xFFFFFFFF) {
                throw new Error('The ZIP backup exceeds the supported ZIP archive size.');
            }
            const endRecord = new Uint8Array(22);
            const endView = new DataView(endRecord.buffer);
            write32(endView, 0, 0x06054B50);
            write16(endView, 4, 0);
            write16(endView, 6, 0);
            write16(endView, 8, files.length);
            write16(endView, 10, files.length);
            write32(endView, 12, centralSize);
            write32(endView, 16, localSize);
            write16(endView, 20, 0);

            return new Blob([...localParts, ...centralParts, endRecord], { type: 'application/zip' });
        }

        function readStoredZipEntries(buffer) {
            const bytes = new Uint8Array(buffer);
            const view = new DataView(buffer);
            const decoder = new TextDecoder();
            const entries = new Map();
            const crcTable = new Uint32Array(256);
            for (let index = 0; index < crcTable.length; index += 1) {
                let value = index;
                for (let bit = 0; bit < 8; bit += 1) {
                    value = value & 1 ? 0xEDB88320 ^ (value >>> 1) : value >>> 1;
                }
                crcTable[index] = value >>> 0;
            }
            let offset = 0;
            while (offset + 30 <= bytes.length && view.getUint32(offset, true) === 0x04034B50) {
                const flags = view.getUint16(offset + 6, true);
                const method = view.getUint16(offset + 8, true);
                const checksum = view.getUint32(offset + 14, true);
                const compressedSize = view.getUint32(offset + 18, true);
                const uncompressedSize = view.getUint32(offset + 22, true);
                const nameLength = view.getUint16(offset + 26, true);
                const extraLength = view.getUint16(offset + 28, true);
                const nameStart = offset + 30;
                const dataStart = nameStart + nameLength + extraLength;
                const dataEnd = dataStart + compressedSize;
                if ((flags & 0x0009) !== 0 || method !== 0 || compressedSize !== uncompressedSize || dataEnd > bytes.length) {
                    throw new Error('Unsupported or invalid ZIP entry. Select a CSV ZIP downloaded from COREBIQ.');
                }
                const name = decoder.decode(bytes.subarray(nameStart, nameStart + nameLength));
                if (name.includes('..') || name.startsWith('/') || entries.has(name)) {
                    throw new Error('The ZIP contains an invalid or duplicate file path.');
                }
                const data = bytes.subarray(dataStart, dataEnd);
                let actualChecksum = 0xFFFFFFFF;
                for (const byte of data) {
                    actualChecksum = crcTable[(actualChecksum ^ byte) & 0xFF] ^ (actualChecksum >>> 8);
                }
                actualChecksum = (actualChecksum ^ 0xFFFFFFFF) >>> 0;
                if (actualChecksum !== checksum) throw new Error(`The ZIP entry ${name} is corrupted.`);
                entries.set(name, decoder.decode(data));
                offset = dataEnd;
            }
            if (!entries.size) throw new Error('The ZIP archive is empty or uses an unsupported format.');
            return entries;
        }

        function parseCsv(text, delimiter = ',', requireId = true) {
            const rows = [];
            let row = [];
            let value = '';
            let quoted = false;
            const source = text.replace(/^\uFEFF/, '');
            for (let index = 0; index < source.length; index += 1) {
                const character = source[index];
                if (quoted) {
                    if (character === '"' && source[index + 1] === '"') {
                        value += '"';
                        index += 1;
                    } else if (character === '"') {
                        quoted = false;
                    } else {
                        value += character;
                    }
                } else if (character === '"' && value === '') {
                    quoted = true;
                } else if (character === delimiter) {
                    row.push(value);
                    value = '';
                } else if (character === '\n' || character === '\r') {
                    if (character === '\r' && source[index + 1] === '\n') index += 1;
                    row.push(value);
                    if (row.some(cell => cell !== '')) rows.push(row);
                    row = [];
                    value = '';
                } else {
                    value += character;
                }
            }
            if (quoted) throw new Error('A CSV file contains an unterminated quoted field.');
            if (value !== '' || row.length) {
                row.push(value);
                if (row.some(cell => cell !== '')) rows.push(row);
            }
            if (!rows.length) throw new Error('A collection CSV is empty.');
            const headers = rows.shift().map(header => header.trim());
            if (headers.some(header => !header) || new Set(headers).size !== headers.length) {
                throw new Error('A CSV file has missing or duplicate column names.');
            }
            if (requireId && !headers.includes('id')) throw new Error('Each collection CSV must include an id column.');
            return rows.map((cells, rowIndex) => {
                if (cells.length !== headers.length) {
                    throw new Error(`CSV row ${rowIndex + 2} has ${cells.length} values; expected ${headers.length}.`);
                }
                return Object.fromEntries(headers.map((header, index) => [header, cells[index]]));
            });
        }

        function restoreCsvValue(value, type) {
            if (type === 'null') return null;
            if (type === 'number') {
                const number = Number(value);
                if (!Number.isFinite(number)) throw new Error(`Invalid number in backup CSV: ${value}`);
                return number;
            }
            if (type === 'boolean') {
                if (value !== 'true' && value !== 'false') throw new Error(`Invalid boolean in backup CSV: ${value}`);
                return value === 'true';
            }
            if (type === 'timestamp') {
                const date = new Date(value);
                if (!Number.isFinite(date.getTime())) throw new Error(`Invalid timestamp in backup CSV: ${value}`);
                return Timestamp.fromDate(date);
            }
            if (type === 'object' || type === 'array') {
                let parsed;
                try {
                    parsed = JSON.parse(value);
                } catch {
                    throw new Error('A nested object or array in the CSV is not valid JSON.');
                }
                if ((type === 'array') !== Array.isArray(parsed) || (type === 'object' && (!parsed || Array.isArray(parsed) || typeof parsed !== 'object'))) {
                    throw new Error(`A CSV cell does not match its expected ${type} type.`);
                }
                return restoreNestedTimestamps(parsed);
            }
            if (type === 'string' && value.startsWith("'")) {
                const original = value.slice(1);
                if (/^\s*[=+\-@]/.test(original) || /^'\s*[=+\-@]/.test(original)) return original;
            }
            if (!type && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) {
                const date = new Date(value);
                if (Number.isFinite(date.getTime())) return Timestamp.fromDate(date);
            }
            return value;
        }

        function restoreNestedTimestamps(value) {
            if (typeof value === 'string') {
                if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) {
                    const date = new Date(value);
                    if (Number.isFinite(date.getTime())) return Timestamp.fromDate(date);
                }
                return value;
            }
            if (Array.isArray(value)) return value.map(restoreNestedTimestamps);
            if (value && typeof value === 'object') {
                return Object.fromEntries(Object.entries(value).map(([key, nestedValue]) => [
                    key,
                    restoreNestedTimestamps(nestedValue)
                ]));
            }
            return value;
        }

        function backupDocumentReference(collectionName, id) {
            return collectionName === 'settings'
                ? doc(db, 'settings', id)
                : doc(collection(db, collectionName), id);
        }

        function importedSequenceNumber(collectionName, prefix, value) {
            const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const match = String(value || '').match(new RegExp(`^${escaped}-(\\d+)$`));
            if (match) return Number(match[1]);
            const legacyMatch = {
                branches: /^BRA-(\d+)$/i,
                staff: /^STA-(\d+)$/i,
                ledgers: /^LD\/COREBIQ\/(\d+)$/i
            }[collectionName]?.exec(String(value || ''));
            return legacyMatch ? Number(legacyMatch[1]) : null;
        }

        function chunkImportRecords(records) {
            const chunks = [];
            let chunk = [];
            let chunkSize = 0;
            const maxChunkSize = 5 * 1024 * 1024;
            const encoder = new TextEncoder();
            records.forEach(record => {
                const recordSize = encoder.encode(JSON.stringify(record.data)).length;
                if (recordSize > 900 * 1024) {
                    throw new Error(`Document ${record.id} is too large to safely import.`);
                }
                if (chunk.length && (chunk.length >= 200 || chunkSize + recordSize > maxChunkSize)) {
                    chunks.push(chunk);
                    chunk = [];
                    chunkSize = 0;
                }
                chunk.push(record);
                chunkSize += recordSize;
            });
            if (chunk.length) chunks.push(chunk);
            return chunks;
        }

        function getBackupRecordDate(record) {
            const value = record.date || record.createdAt || record.updatedAt;
            if (!value) return '';
            if (typeof value === 'string') return value.slice(0, 10);
            if (value instanceof Date) return value.toISOString().slice(0, 10);
            if (typeof value.toDate === 'function') return value.toDate().toISOString().slice(0, 10);
            if (typeof value.seconds === 'number') return new Date(value.seconds * 1000).toISOString().slice(0, 10);
            return '';
        }

        async function getAllCollectionDocuments(collectionName) {
            const records = [];
            let lastDocument = null;
            while (true) {
                const constraints = [
                    orderBy(documentId()),
                    limit(500)
                ];
                if (lastDocument) constraints.push(startAfter(lastDocument));
                const snapshot = await getDocs(query(collection(db, collectionName), ...constraints));
                snapshot.forEach(documentSnapshot => {
                    records.push({ ...documentSnapshot.data(), id: documentSnapshot.id });
                });
                if (snapshot.size < 500) return records;
                lastDocument = snapshot.docs[snapshot.docs.length - 1];
            }
        }

        // --- 1. EXPORT MODULE (CSV) ---
        window.executeExport = async function() {
            const btn = document.getElementById('exportBtn');
            const moduleName = document.getElementById('exportModule').value;
            const fromDate = document.getElementById('exportFromDate').value;
            const toDate = document.getElementById('exportToDate').value;

            if (!Object.hasOwn(MODULE_CSV_CONFIG,moduleName)) return alert("Please select a supported module.");
            if (!auth.currentUser || !window.currentUser?.role) return alert("Your access profile is not ready.");
            if (window.currentUser.role !== "admin" && !window.currentUser.branch) return alert("No assigned branch.");
            if (fromDate && toDate && fromDate > toDate) return alert("Start date must be on or before end date.");

            btn.disabled = true;
            btn.replaceChildren(window.createCareLoader?.("Exporting...","compact") || document.createTextNode("Exporting..."));

            try {
                // Apply Branch Restrictions
                let q = collection(db, moduleName);
                if (window.currentUser && window.currentUser.role !== 'admin') {
                    // Global collections like branches might not have a branch field, handled safely
                    if(moduleName === 'branches') {
                        // Branch records use the 'name' field, not 'branch'.
                        // An unfiltered branches query is denied by Firestore rules.
                        q = query(collection(db, moduleName), where("name", "==", window.currentUser.branch));
                    } else {
                        q = query(collection(db, moduleName), where("branch", "==", window.currentUser.branch));
                    }
                }

                const uid = auth.currentUser.uid;
                const role = window.currentUser.role;
                const branch = window.currentUser.branch;
                const assertScope = () => {
                    if (auth.currentUser?.uid !== uid || window.currentUser?.role !== role || window.currentUser?.branch !== branch) throw new Error('Export account scope changed.');
                };
                const bounded = moduleName === 'transactions' && fromDate && toDate &&
                    window.confirm('Use fast date-indexed export? Continue only if transaction dateKey migration has been verified. Records without dateKey are excluded. Cancel uses the legacy complete scan.');
                if (bounded) q = query(q, where('dateKey', '>=', fromDate), where('dateKey', '<=', toDate), orderBy('dateKey'));
                const dataArrayPages = [];
                let cursor = null;
                while (true) {
                    assertScope();
                    const snap = await getDocs(query(q, orderBy(documentId()), ...(cursor ? [startAfter(cursor)] : []), limit(500)));
                    assertScope();
                    snap.forEach(item => dataArrayPages.push({ ...item.data(), id: item.id }));
                    if (snap.size < 500) break;
                    cursor = snap.docs[snap.docs.length - 1];
                }
                let dataArray = dataArrayPages;

                if (dataArray.length === 0) {
                    alert("No data found for the selected module and branch.");
                    btn.disabled = false;
                    btn.innerHTML = `<span class="material-symbols-rounded">table_view</span> Generate CSV Export`;
                    return;
                }

                // In-memory Date Filtering (Handles strings 'YYYY-MM-DD' and Firestore Timestamps)
                if (fromDate || toDate) {
                    dataArray = dataArray.filter(item => {
                        let itemDateStr = "";
                        // Determine which field holds the date based on common schemas
                        if (item.date) itemDateStr = normalizeDateKey(item.date);
                        else if (item.createdAt && item.createdAt.seconds) {
                            itemDateStr = normalizeDateKey(new Date(item.createdAt.seconds * 1000));
                        }

                        if (!itemDateStr) return true; // If no date field exists, keep the record

                        let keep = true;
                        if (fromDate && itemDateStr < fromDate) keep = false;
                        if (toDate && itemDateStr > toDate) keep = false;
                        return keep;
                    });
                }

                if (dataArray.length === 0) {
                    alert("No data found within the selected date range.");
                } else {
                    const csvData = convertToCSV(dataArray);
                    const filename = `COREBIQ_${moduleName.toUpperCase()}_Export_${new Date().toISOString().split('T')[0]}.csv`;
                    downloadFile(csvData, filename, 'text/csv;charset=utf-8;');
                }

            } catch (error) {
                console.error("Export Error: ", error);
                alert("Failed to export data. Please check your permissions and connection.");
            }

            btn.disabled = false;
            btn.innerHTML = `<span class="material-symbols-rounded">table_view</span> Generate CSV Export`;
        };

        // --- 2. FULL DATABASE BACKUP (JSON / ZIP) ---
        window.executeFullBackup = async function(format = 'json') {
            if (!auth.currentUser || window.currentUser?.role !== 'admin') return alert('Administrator access required.');
            const jsonBtn = document.getElementById('backupBtn');
            const zipBtn = document.getElementById('backupZipBtn');
            const csvBtn = document.getElementById('backupCsvBtn');
            const buttons = [jsonBtn, zipBtn, csvBtn];
            const originalLabels = [
                '<span class="material-symbols-rounded">data_object</span> Download Full Backup (.json)',
                '<span class="material-symbols-rounded">folder_zip</span> Download Full Backup (.zip)',
                '<span class="material-symbols-rounded">table_view</span> Download Full Backup (CSV .zip)'
            ];
            if (!['json', 'zip', 'csv'].includes(format)) {
                throw new Error(`Unsupported backup format: ${format}`);
            }
            const fromDate = document.getElementById('backupFromDate').value;
            const toDate = document.getElementById('backupToDate').value;
            if (fromDate && toDate && fromDate > toDate) {
                return alert('The start date must be on or before the end date.');
            }
            const formatLabel = format === 'csv' ? 'a ZIP of CSV files' : format.toUpperCase();
            if (!await (window.careConfirm ?? window.confirm.bind(window))(`Are you sure you want to download the full database backup as ${formatLabel}? This may take some time.`)) return;

            buttons.forEach(button => { button.disabled = true; });
            const activeButton = format === 'csv' ? csvBtn : format === 'zip' ? zipBtn : jsonBtn;
            activeButton.replaceChildren(window.createCareLoader?.("Packaging Databases...","compact") || document.createTextNode("Packaging Databases..."));

            try {
                const collectionsToBackup = [
                    'appointments',
                    'booking_requests',
                    'branches',
                    'daily_attendance',
                    'estimates',
                    'leave_requests',
                    'ledger_categories',
                    'ledgers',
                    'patients',
                    'staff',
                    'therapists',
                    'transactions',
                    'users'
                ];
                const fullBackupData = {};

                for (const collectionName of collectionsToBackup) {
                    activeButton.replaceChildren(window.createCareLoader?.(`Loading ${collectionName}...`,"compact") || document.createTextNode(`Loading ${collectionName}...`));
                    const records = await getAllCollectionDocuments(collectionName);
                    fullBackupData[collectionName] = records.filter(record => {
                        if (!fromDate && !toDate) return true;
                        const recordDate = getBackupRecordDate(record);
                        if (!recordDate) return true;
                        return (!fromDate || recordDate >= fromDate)
                            && (!toDate || recordDate <= toDate);
                    });
                }

                const companyProfile = await getDoc(doc(db, 'settings', 'company_profile'));
                fullBackupData.settings = companyProfile.exists()
                    ? [{ ...companyProfile.data(), id: 'company_profile' }]
                    : [];

                const date = new Date().toISOString().split('T')[0];
                if (format === 'zip' || format === 'csv') {
                    const files = Object.entries(fullBackupData).map(([collectionName, records]) => ({
                        name: `${collectionName}.${format === 'csv' ? 'csv' : 'json'}`,
                        content: format === 'csv'
                            ? convertBackupRecordsToCSV(records)
                            : JSON.stringify(records, null, 2)
                    }));
                    files.unshift({
                        name: 'manifest.json',
                        content: JSON.stringify({
                            format: `COREBIQ Firestore ${format.toUpperCase()} backup`,
                            generatedAt: new Date().toISOString(),
                            dateRange: { from: fromDate || null, to: toDate || null },
                            csvNotes: format === 'csv'
                                ? 'Each row is one document. Nested arrays and objects are JSON-encoded in their cell. Timestamps are ISO 8601 strings.'
                                : undefined,
                            collections: Object.fromEntries(
                                Object.entries(fullBackupData).map(([name, records]) => [name, records.length])
                            ),
                            csvTypes: format === 'csv'
                                ? Object.fromEntries(Object.entries(fullBackupData).map(([name, records]) => [
                                    name,
                                    Object.fromEntries(records.map(record => [record.id, Object.fromEntries(
                                        Object.entries(record).map(([field, value]) => [
                                            field,
                                            value === null ? 'null'
                                                : value instanceof Date || (value && typeof value.toDate === 'function') ? 'timestamp'
                                                    : Array.isArray(value) ? 'array'
                                                        : value && typeof value === 'object' ? 'object'
                                                            : typeof value === 'number' ? 'number'
                                                                : typeof value === 'boolean' ? 'boolean'
                                                                    : 'string'
                                        ])
                                    )]))
                                ]))
                                : undefined
                        }, null, 2)
                    });
                    const zipBlob = createZipBlob(files);
                    const suffix = format === 'csv' ? 'CSV' : 'JSON';
                    downloadFile(zipBlob, `COREBIQ_FULL_BACKUP_${suffix}_${date}.zip`, 'application/zip');
                } else {
                    downloadFile(
                        JSON.stringify(fullBackupData, null, 2),
                        `COREBIQ_FULL_BACKUP_${date}.json`,
                        'application/json'
                    );
                }
            } catch (error) {
                console.error('Backup Error:', error);
                alert(`Failed to create backup: ${error.message || 'Ensure you have Admin permissions and a stable connection.'}`);
            } finally {
                buttons.forEach((button, index) => {
                    button.disabled = false;
                    button.innerHTML = originalLabels[index];
                });
            }
        };

        let skippedImportRecords = [];
        window.downloadImportSkippedReport = function() {
            if (!skippedImportRecords.length) return;
            downloadFile(
                convertToCSV(skippedImportRecords),
                `COREBIQ_IMPORT_SKIPPED_${new Date().toISOString().slice(0, 10)}.csv`,
                'text/csv;charset=utf-8;'
            );
        };

        window.importFullCsvBackup = async function() {
            const button = document.getElementById('backupImportBtn');
            const fileInput = document.getElementById('backupImportFile');
            const status = document.getElementById('backupImportStatus');
            const reportButton = document.getElementById('backupImportReportBtn');
            const user = window.currentUser;
            if (user?.role !== 'admin') {
                alert('Only an administrator can import a full system backup.');
                return;
            }
            const file = fileInput.files?.[0];
            if (!file) {
                alert('Select a CSV backup ZIP first.');
                return;
            }
            if (!await (window.careConfirm ?? window.confirm.bind(window))('Import this CSV backup? New document IDs will be added; existing IDs will be skipped. No existing documents will be overwritten or deleted.')) return;

            button.disabled = true;
            fileInput.disabled = true;
            reportButton.hidden = true;
            skippedImportRecords = [];
            status.textContent = 'Validating backup archive...';
            let added = 0;
            let skipped = 0;
            try {
                const entries = readStoredZipEntries(await file.arrayBuffer());
                const manifestText = entries.get('manifest.json');
                if (!manifestText) throw new Error('The ZIP is missing manifest.json.');
                const manifest = JSON.parse(manifestText);
                if (manifest.format !== 'COREBIQ Firestore CSV backup' || !manifest.collections || typeof manifest.collections !== 'object') {
                    throw new Error('This is not a supported COREBIQ CSV backup archive.');
                }
                const allowedCollections = new Set([
                    'appointments', 'booking_requests', 'branches', 'daily_attendance',
                    'estimates', 'leave_requests', 'ledger_categories', 'ledgers',
                    'patients', 'settings', 'staff', 'tasks', 'therapists',
                    'transactions', 'users'
                ]);
                const recordsByCollection = new Map();
                for (const [collectionName, count] of Object.entries(manifest.collections)) {
                    if (!allowedCollections.has(collectionName) || !Number.isInteger(count) || count < 0) {
                        throw new Error(`The backup manifest contains an invalid collection: ${collectionName}.`);
                    }
                    if (collectionName === 'tasks') {
                        skipped += count;
                        skippedImportRecords.push({collection:collectionName,id:'*',reason:'Legacy cloud tasks excluded: My Tasks is device-local only'});
                        continue;
                    }
                    const csvName = `${collectionName}.csv`;
                    const csvText = entries.get(csvName);
                    if (csvText === undefined) throw new Error(`The backup is missing ${csvName}.`);
                    const typeMap = manifest.csvTypes?.[collectionName] || {};
                    const csvRows = parseCsv(csvText);
                    if (csvRows.length !== count) {
                        throw new Error(`${csvName} row count does not match the backup manifest.`);
                    }
                    const seenIds = new Set();
                    const records = [];
                    for (const row of csvRows) {
                        const id = row.id.trim();
                        if (!id || id.includes('/')) throw new Error(`${csvName} contains an empty or invalid document ID.`);
                        if (seenIds.has(id)) {
                            skippedImportRecords.push({ collection: collectionName, id, reason: 'duplicate ID in backup' });
                            skipped += 1;
                            continue;
                        }
                        seenIds.add(id);
                        const record = {};
                        for (const [field, value] of Object.entries(row)) {
                            if (field === 'id') continue;
                            record[field] = restoreCsvValue(value, typeMap[id]?.[field]);
                        }
                        if (DOCUMENT_ID_CONFIG.some(config => config.collection === collectionName)) {
                            record.id = id;
                        }
                        if (collectionName === "patients" && typeof record.name === "string") record.nameSearch = normalizePatientName(record.name);
                        records.push({ id, data: record });
                    }
                    recordsByCollection.set(collectionName, records);
                }

                if (['users','branches','appointments','transactions','ledgers','ledger_categories'].some(name=>recordsByCollection.get(name)?.length)) throw new Error('This archive contains protected identity, licence or financial records. A controlled server-side migration is required; no records have been imported.');
                const total = [...recordsByCollection.values()].reduce((sum, records) => sum + records.length, 0);
                let completed = 0;
                for (const [collectionName, records] of recordsByCollection) {
                    const idConfig = DOCUMENT_ID_CONFIG.find(config => config.collection === collectionName);
                    let counterBeforeImport = null;
                    if (idConfig) {
                        const importedSequenceValues = idConfig.sourceField
                            ? records.map(record => record.data[idConfig.sourceField])
                            : records.map(record => record.id);
                        counterBeforeImport = await advanceDocumentIdCounter(
                            db, collectionName, idConfig.prefix, importedSequenceValues, true
                        );
                    }
                    for (const chunk of chunkImportRecords(records)) {
                        const createdIds = await runTransaction(db, async transaction => {
                            const references = chunk.map(record => backupDocumentReference(collectionName, record.id));
                            const snapshots = [];
                            for (const reference of references) snapshots.push(await transaction.get(reference));
                            const created = [];
                            snapshots.forEach((snapshot, index) => {
                                if (snapshot.exists()) return;
                                const sequenceValue = idConfig?.sourceField
                                    ? chunk[index].data[idConfig.sourceField]
                                    : chunk[index].id;
                                const sequenceNumber = idConfig && importedSequenceNumber(collectionName, idConfig.prefix, sequenceValue);
                                if (counterBeforeImport !== null && sequenceNumber !== null && sequenceNumber <= counterBeforeImport) {
                                    throw new Error(`Cannot import unused ${collectionName} ID ${sequenceValue}: it was already reserved. Existing records are skipped; use a new, higher ID.`);
                                }
                                transaction.set(references[index], chunk[index].data);
                                created.push(chunk[index].id);
                            });
                            return created;
                        });
                        const createdSet = new Set(createdIds);
                        added += createdIds.length;
                        chunk.forEach(record => {
                            if (!createdSet.has(record.id)) {
                                skipped += 1;
                                skippedImportRecords.push({
                                    collection: collectionName,
                                    id: record.id,
                                    reason: 'document ID already exists'
                                });
                            }
                        });
                        completed += chunk.length;
                        status.textContent = `Imported ${completed.toLocaleString()} of ${total.toLocaleString()} documents...`;
                    }
                }
                reportButton.hidden = skippedImportRecords.length === 0;
                status.textContent = `Import complete. Added ${added.toLocaleString()} documents; skipped ${skipped.toLocaleString()} duplicate IDs.`;
                alert(status.textContent);
            } catch (error) {
                console.error('CSV backup import failed:', error);
                reportButton.hidden = skippedImportRecords.length === 0;
                status.textContent = `Import stopped after adding ${added.toLocaleString()} documents and skipping ${skipped.toLocaleString()} IDs. ${error.message}`;
                alert(status.textContent);
            } finally {
                button.disabled = false;
                fileInput.disabled = false;
            }
        };

async function initializeDemoLoader() {
    const card = document.getElementById('admin-demo-card');
    const select = document.getElementById('demoBranch');
    const button = document.getElementById('loadDemoBtn');
    const status = document.getElementById('demoStatus');
    if (!card || !select || !button || !status || window.currentUser?.role !== 'admin') return;
    card.style.display = 'block';
    const remove = document.getElementById('removeDemoBtn');
    if (remove) remove.onclick = async () => {
        if (!select.value || button.disabled || remove.disabled) return;
        if (!confirm('Remove only original demo records for this branch? Back up first. Related records may block removal.')) return;
        remove.disabled = button.disabled = true;
        status.textContent = 'Checking demo dependencies…';
        try {
            const result = await httpsCallable(getFunctions(app,'us-central1'),'loadCareDemoData')({branchId:select.value,confirm:true,action:'remove'});
            status.textContent = result.data.removed + ' demo records removed. Refresh relevant modules.';
        } catch(error) { status.textContent = 'Removal blocked: ' + error.message; }
        finally { remove.disabled = button.disabled = false; }
    };
    button.disabled = true;
    try {
        const snapshot = await getDocs(collection(db,'branches'));
        select.replaceChildren(new Option('Select branch',''));
        snapshot.forEach(item => {
            if (item.data().name) select.add(new Option(item.data().name,item.id));
        });
        button.disabled = false;
    } catch (error) {
        status.textContent = 'Cannot load branches: ' + error.message;
        return;
    }
    button.onclick = async () => {
        if (!select.value) {status.textContent = 'Select a test branch first.';return;}
        if (!confirm('Create fictional records in the selected branch? They will appear in normal app lists. Use only a test branch. Existing records will not be overwritten.')) return;
        button.disabled = true;
        status.textContent = 'Loading demo data…';
        try {
            const result = await httpsCallable(getFunctions(app,'us-central1'),'loadCareDemoData')({branchId:select.value,confirm:true});
            status.textContent = result.data.created + ' demo records created; ' + result.data.skipped + ' already present. Refresh the relevant modules.';
        } catch(error) {
            status.textContent = 'Demo load failed: ' + error.message + ' (Check Firebase function deployment and administrator permissions.)';
        } finally {button.disabled = false;}
    };
}

function initializeSystemAudit() {
    const card = document.getElementById('systemAuditCard');
    if (!card || window.currentUser?.role !== 'admin') return;
    card.style.display = 'block';
    const run = document.getElementById('runSystemAudit');
    const output = document.getElementById('systemAuditOutput');
    const exportBtn = document.getElementById('exportSystemAudit');
    const printBtn = document.getElementById('printSystemAudit');
    let report = [], auditDate = '';
    const render = () => {
        output.replaceChildren();
        if (!report.length) return;
        const summary = document.createElement('div');
        summary.className = 'audit-summary';
        for (const status of ['PASS','FAIL','NOT TESTED']) {
            const item = document.createElement('div');
            item.className = 'audit-count';
            item.dataset.status = status;
            item.textContent = status + ': ' + report.filter(r=>r.status===status).length;
            summary.append(item);
        }
        const date = document.createElement('p'); date.textContent = 'Audit: '+auditDate;
        const progress = document.createElement('progress'); progress.max=report.length; progress.value=report.filter(r=>r.status!=='NOT TESTED').length;
        progress.setAttribute('aria-label','Checks executed');
        output.append(date,summary,progress);
        for (const r of report) {
            const row=document.createElement('details'); row.className='audit-result';
            const heading=document.createElement('summary');
            const badge=document.createElement('span'); badge.className='audit-status'; badge.dataset.status=r.status; badge.textContent=r.status;
            heading.append(badge,document.createTextNode(' '+r.check));
            const detail=document.createElement('p'); detail.textContent=r.detail;
            row.append(heading,detail); output.append(row);
        }
    };
    const sandbox = document.getElementById('runSandboxAudit');
    if (sandbox) sandbox.onclick = () => {
        if(run.disabled)return;
        report=[];auditDate=new Date().toISOString()+' | SANDBOX (fictional, in memory)';
        const check=(name,actual,expected)=>report.push({check:'Sandbox: '+name,status:actual===expected?'PASS':'FAIL',detail:'Simulated result: '+actual+'; expected: '+expected+'; no live database access.'});
        const vouchers=[{type:'Sales',amount:150000},{type:'Receipt',mode:'Cash',amount:60000},{type:'Receipt',mode:'Bank',amount:40000},{type:'Payment',mode:'Cash',amount:30000},{type:'Payment',mode:'Bank',amount:20000}];
        const balance=(mode,opening)=>vouchers.filter(v=>v.mode===mode).reduce((n,v)=>n+(v.type==='Receipt'?v.amount:-v.amount),opening);
        check('Cash closing balance',balance('Cash',10000),40000);
        check('Bank closing balance',balance('Bank',100000),120000);
        check('Billed sales',vouchers.filter(v=>v.type==='Sales').reduce((n,v)=>n+v.amount,0),150000);
        check('Receivables',150000-vouchers.filter(v=>v.type==='Receipt').reduce((n,v)=>n+v.amount,0),50000);
        const salary={basic:1500000,allowance:100000,deduction:50000,status:'Draft'};
        const net=salary.basic+salary.allowance-salary.deduction;
        check('Net payroll',net,1550000);
        const transition=(status,next,role,amount)=>role==='admin'&&((status==='Draft'&&next==='Approved')||(status==='Approved'&&next==='Paid'&&amount===net)||(status==='Paid'&&next==='Reversed'&&amount===net));
        check('Approval simulation',transition('Draft','Approved','admin',0),true);
        check('Staff approval denied simulation',transition('Draft','Approved','user',0),false);
        check('Incorrect payment rejected simulation',transition('Approved','Paid','admin',1),false);
        check('Payment simulation',transition('Approved','Paid','admin',net),true);
        check('Reversal simulation',transition('Paid','Reversed','admin',net),true);
        check('Payment and reversal net effect',-net+net,0);
        const visible=(role,branch,rows)=>rows.filter(v=>role==='admin'||v.branch===branch);
        const rows=[{branch:'A'},{branch:'B'}];
        check('Branch filtering simulation',visible('user','A',rows).length,1);
        check('Administrator filtering simulation',visible('admin','A',rows).length,2);
        for(const name of ['Production Firestore permissions','Actual dashboard rendering','Print layout','Android native APK','Actual bank statement reconciliation'])report.push({check:name,status:'NOT TESTED',detail:'Requires separate integration or live acceptance testing; sandbox results do not establish production behavior.'});
        render();exportBtn.disabled=false;printBtn.disabled=false;
    };
    run.onclick = async () => {
        run.disabled = true; exportBtn.disabled = true; printBtn.disabled = true; report = []; auditDate = new Date().toISOString();
        output.textContent = 'Running read-only checks…';
        const record = (check,status,detail) => report.push({check,status,detail});
        try {
            for (const name of ['branches','patients','appointments','staff','therapists','daily_attendance','leave_requests','estimates','booking_requests','transactions','ledgers','ledger_categories','ledger_masters','payroll']) {
                try {
                    const snap = await getDocs(query(collection(db,name),limit(1)));
                    record(name,'PASS',snap.empty?'Readable; no records returned':'Readable; sample record exists');
                } catch(e) { record(name,'FAIL',String(e.code || 'read-error')); }
            }
            // Read-only, bounded integrity scan; never infer reconciliation from an empty collection.
            try {
                const snap = await getDocs(query(collection(db,'transactions'),limit(1001)));
                if (snap.size > 1000) record('Saved transaction integrity','NOT TESTED','More than 1000 records; paginated audit required');
                else if (snap.empty) record('Saved transaction integrity','NOT TESTED','No saved transactions to validate');
                else {
                    let invalid=0, both=0;
                    for(const item of snap.docs) {
                        const v=item.data(), a=v.cashIn, b=v.cashOut;
                        if(typeof a!=='number'||typeof b!=='number'||!Number.isFinite(a)||!Number.isFinite(b)||a<0||b<0) invalid++;
                        else if(a>0&&b>0) both++;
                    }
                    record('Saved transaction integrity',invalid||both?'FAIL':'PASS',snap.size+' records; '+invalid+' invalid amounts; '+both+' records with both inflow and outflow (review if unexpected). Not a bank reconciliation.');
                }
            } catch(e) { record('Saved transaction integrity','FAIL',String(e.code||'read-error')); }
            try {
                const [appointments,transactions]=await Promise.all(['appointments','transactions'].map(name=>getDocs(query(collection(db,name),limit(1001)))));
                if(appointments.size>1000||transactions.size>1000||appointments.empty) record('Appointment billing reconciliation','NOT TESTED','Empty appointment collection or audit limit exceeded');
                else {
                    const paise=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&Number.isSafeInteger(Math.round(v*100))&&Math.abs(v*100-Math.round(v*100))<0.000001?Math.round(v*100):null;
                    const linked=new Map();
                    for(const d of transactions.docs){const v=d.data();if(!v.linkedAptId||v.linkedPayrollId)continue;const rows=linked.get(v.linkedAptId)||[];rows.push(v);linked.set(v.linkedAptId,rows);}
                    let checked=0,issues=0;
                    const appointmentIds=new Set(appointments.docs.map(d=>d.id));
                    const orphanLinks=[...linked.keys()].filter(id=>!appointmentIds.has(id)).length;
                    for(const d of appointments.docs){
                        const v=d.data();if(['cancelled','canceled'].includes(String(v.status||'').toLowerCase()))continue;
                        checked++;const fee=paise(v.fee??v.totalFee),advance=paise(v.advance??0),rows=linked.get(d.id)||[];
                        const sales=rows.filter(x=>x.type==='Sales'), receipts=rows.filter(x=>x.type==='Receipt'), amounts=receipts.map(x=>paise(x.cashIn));
                        if(fee===null||advance===null||rows.some(x=>x.branch!==v.branch)||sales.length>1||(fee>0&&sales.length!==1)||sales.some(x=>paise(x.cashOut)!==fee)||receipts.length>1||amounts.some(x=>x===null)||amounts.reduce((a,b)=>a+b,0)!==advance||advance>fee)issues++;
                    }
                    record('Appointment billing reconciliation',issues||orphanLinks?'FAIL':!checked?'NOT TESTED':'PASS',checked+' non-cancelled appointments checked; '+orphanLinks+' missing appointment links; '+issues+' inconsistent with current dashboard billing rules. No data changed.');
                }
            } catch(e){record('Appointment billing reconciliation','FAIL',String(e.code||'read-error'));}
            try {
                const snap=await getDocs(query(collection(db,'payroll'),limit(1001)));
                if(snap.empty||snap.size>1000) record('Saved payroll integrity','NOT TESTED','No payroll records or audit limit exceeded');
                else {
                    let invalid=0;
                    for(const d of snap.docs){
                        const v=d.data();
                        if(!Number.isSafeInteger(v.netPaise)||v.netPaise<0||!['Draft','Approved','Paid','Reversed','Cancelled'].includes(v.status)||(['Approved','Paid'].includes(v.status)&&(!v.approvedAt||!v.approvedBy))||(v.status==='Paid'&&(!v.paidAt||!v.paidBy||!v.paymentTransactionId)))invalid++;
                    }
                    record('Saved payroll integrity',invalid?'FAIL':'PASS',snap.size+' records; '+invalid+' missing or invalid salary/status/audit fields. Payment linkage not verified.');
                }
            } catch(e){record('Saved payroll integrity','FAIL',String(e.code||'read-error'));}
            try {
                const [payroll,transactions]=await Promise.all(['payroll','transactions'].map(name=>getDocs(query(collection(db,name),limit(1001)))));
                if(payroll.size>1000||transactions.size>1000) record('Payroll voucher reconciliation','NOT TESTED','Audit limit exceeded');
                else {
                    const byId=new Map(transactions.docs.map(d=>[d.id,d.data()]));
                    const payrollIds=new Set(payroll.docs.map(d=>d.id));
                    const linked=transactions.docs.filter(d=>d.data().linkedPayrollId);
                    let checked=0,issues=linked.filter(d=>!payrollIds.has(d.data().linkedPayrollId)).length;
                    for(const d of payroll.docs){
                        const v=d.data();if(!['Paid','Reversed'].includes(v.status))continue;
                        checked++;
                        const p=byId.get(v.paymentTransactionId), rev=byId.get(v.reversalTransactionId);
                        const amount=v.netPaise/100;
                        const valid=p&&p.linkedPayrollId===d.id&&p.type==='Payment'&&p.branch===v.branch&&p.mode===v.paymentMode&&p.cashOut===amount&&p.cashIn===0;
                        const reversalValid=v.status!=='Reversed'||(rev&&rev.linkedPayrollId===d.id&&rev.reversesTransactionId===v.paymentTransactionId&&rev.type==='Receipt'&&rev.branch===v.branch&&rev.mode===v.paymentMode&&rev.cashIn===amount&&rev.cashOut===0);
                        const count=linked.filter(x=>x.data().linkedPayrollId===d.id).length;
                        if(!Number.isSafeInteger(v.netPaise)||v.netPaise<=0||!valid||!reversalValid||count!==(v.status==='Reversed'?2:1))issues++;
                    }
                    record('Payroll voucher reconciliation',issues?'FAIL':checked?'PASS':'NOT TESTED',checked+' paid/reversed payroll records checked; '+issues+' linkage or amount issues. No bank statement comparison.');
                }
            } catch(e){record('Payroll voucher reconciliation','FAIL',String(e.code||'read-error'));}
            // Isolated arithmetic fixtures: no Firestore writes and no real balances.
            const vouchers = [{type:'Sales',amount:150000},{type:'Receipt',cash:100000},{type:'Payment',cash:-30000},{type:'Expense',bank:-20000}];
            const cash = vouchers.reduce((n,v)=>n+(v.cash||0),0);
            const bank = 100000+vouchers.reduce((n,v)=>n+(v.bank||0),0);
            const receivable = vouchers[0].amount-vouchers[1].cash;
            const net = 1500000+100000-50000;
            for (const [name,actual,expected] of [['Cash fixture',cash,70000],['Bank fixture',bank,80000],['Receivable fixture',receivable,50000],['Payroll fixture',net,1550000]]) {
                record(name,actual===expected?'PASS':'FAIL','Isolated arithmetic only; paise: '+actual+' / '+expected);
            }
            for (const name of ['Branch staff isolation','Actual accounting reconciliation','Payroll approval and payment','Dashboard totals','Print layouts','Android app']) record(name,'NOT TESTED','Requires dedicated integration or live acceptance test');
        } finally {
            render();
            printBtn.disabled = !report.length;
            run.disabled = false; exportBtn.disabled = !report.length;
        }
    };
    exportBtn.onclick = () => {
        const blob = new Blob([convertToCSV(report.map(r=>({auditDate,...r})))],{type:'text/csv;charset=utf-8'});
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a'); a.href=url; a.download='stracare-system-audit.csv'; a.click();
        setTimeout(()=>URL.revokeObjectURL(url),1000);
    };
    printBtn.onclick = () => {
        const w=window.open('','_blank');
        if (!w) { alert('Allow popups to print the audit report.'); return; }
        const d=w.document;
        d.title='Stra Care System Audit';
        const style=d.createElement('style'); style.textContent='body{font:14px Arial;padding:24px;color:#172b40}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ddd;padding:8px;text-align:left}tr{break-inside:avoid}h1{color:#1261A6}'; d.head.append(style);
        const h=d.createElement('h1'); h.textContent='Stra Care — System Audit'; d.body.append(h);
        const p=d.createElement('p'); p.textContent=auditDate+' | Read-only checks and isolated arithmetic'; d.body.append(p);
        const table=d.createElement('table');
        for(const values of [['Check','Status','Detail'],...report.map(r=>[r.check,r.status,r.detail])]) { const tr=table.insertRow(); for(const value of values) tr.insertCell().textContent=value; }
        d.body.append(table); w.focus(); w.print();
    };
    document.getElementById('clearSystemAudit').onclick = () => {
        if (run.disabled) return;
        report=[]; output.textContent=''; exportBtn.disabled=true; printBtn.disabled=true;
    };
}
