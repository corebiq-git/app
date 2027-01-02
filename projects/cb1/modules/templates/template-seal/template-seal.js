import { db } from '../../../js/firebase-config.js';
import { mountA4PagePreview } from '../../../js/a4-page-preview.mjs';
        import { doc, getDoc } from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js';

        let sealProfile=null;
        const choice=document.getElementById('seal-signatory-choice');
        function renderSignatory(){
            if(!sealProfile)return;
            const second=choice.value==='II';
            const prefix=second?'authorisedSignatoryII':'authorisedSignatory';
            const name=String(sealProfile[prefix+'Name']||'').trim();
            const designation=String(sealProfile[prefix+'Designation']||'').trim();
            const qualification=String(sealProfile[prefix+'QualificationLicence']||'').trim();
            document.getElementById('seal-company-designation').textContent=designation||'Designation not set';
            document.getElementById('seal-signatory-name').textContent=name||'Authorised signatory name not set';
            document.getElementById('seal-signatory-designation').textContent=designation||'Designation not set';
            document.getElementById('seal-signatory-qualification').textContent=qualification||'Qualification / Licence No. not set';
        }
        choice.addEventListener('change',renderSignatory);
        async function loadSealCompanyDetails() {
            try {
                const snapshot = await getDoc(doc(db, 'settings', 'company_profile'));
                if (!snapshot.exists()) throw new Error('Company profile has not been configured.');
                const data = snapshot.data();
                sealProfile=data;
                const second=String(data.authorisedSignatoryIIName||'').trim();
                choice.options[1].disabled=!second;
                choice.options[1].textContent=second?'Signatory II — '+second:'Signatory II (not configured)';
                choice.options[0].textContent='Signatory I'+(data.authorisedSignatoryName?' — '+data.authorisedSignatoryName:'');
                if(!second)choice.value='I';
                const companyName = String(data.name || '').trim();
                const signatoryName = String(data.authorisedSignatoryName || '').trim();
                const designation = String(data.authorisedSignatoryDesignation || '').trim();
                const qualificationLicence = String(data.authorisedSignatoryQualificationLicence || '').trim();

                document.getElementById('seal-company-name').textContent = `FOR ${companyName || 'Company name not set'}`;
                document.getElementById('seal-company-designation').textContent = designation || 'Designation not set';
                document.getElementById('seal-signatory-name').textContent = signatoryName || 'Authorised signatory name not set';
                document.getElementById('seal-signatory-designation').textContent = designation || 'Designation not set';
                document.getElementById('seal-signatory-qualification').textContent = qualificationLicence || 'Qualification / Licence No. not set';
                document.getElementById('seal-sincerely-company').textContent = companyName || 'Company name not set';
                renderSignatory();
            } catch (error) {
                sealProfile=null;choice.options[1].disabled=true;choice.value='I';
                console.error('Could not load seal details from the company profile:', error);
                document.getElementById('seal-company-name').textContent = 'FOR Company details unavailable';
                document.getElementById('seal-company-designation').textContent = 'Company details unavailable';
                document.getElementById('seal-signatory-name').textContent = 'Company details unavailable';
                document.getElementById('seal-signatory-designation').textContent = 'Company details unavailable';
                document.getElementById('seal-signatory-qualification').textContent = 'Company details unavailable';
                document.getElementById('seal-sincerely-company').textContent = 'Company details unavailable';
            }
        }

        mountA4PagePreview(document.querySelector('#seal-module .seal-a4-sheet'));
        loadSealCompanyDetails();

        window.selectSeal = function(sealType) {
            const sealDisplays = {
                company: 'block',
                doctor: 'flex',
                sincerely: 'block',
                payment: 'flex',
                signature: 'flex'
            };
            const display = sealDisplays[sealType];
            if (!display) throw new Error(`Unsupported seal type: ${sealType}`);

            ['company', 'doctor', 'sincerely', 'payment', 'signature'].forEach(type => {
                document.getElementById(`opt-${type}`).classList.toggle('active', type === sealType);
                document.getElementById(`opt-${type}`).querySelector('input').checked = type === sealType;
                document.getElementById(`seal-${type}`).style.display = type === sealType ? display : 'none';
            });
        }
