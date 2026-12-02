'use strict';

const site = 'https://stracares.in/';
const bookingPage = 'https://app.corebiq.com/p1/stracare/modules/crm/public-booking/public-booking.html';
const bookingPrivacy = 'https://app.stracares.in/policy.html';
const reception = '+919744902555';
const reviewsLink = 'https://www.google.com/maps?cid=1338525241278852558';
const socials = [
  ['facebook', 'Facebook', '@Stracare.physio', 'https://facebook.com/Stracare.physio'],
  ['instagram', 'Instagram', '@Stracare.physio', 'https://instagram.com/Stracare.physio'],
  ['star', 'Google Reviews', 'Stra Care · Mahe / Azhiyur', reviewsLink],
];

const branches = [
  {name:'Mahe', area:'NH 66, Azhiyur', phone:'+918590243951', map:'https://maps.app.goo.gl/Ewr3Pk43cDduLNr28'},
  {name:'Chokli', area:'Pallikkuni', phone:'+917306962564', map:'https://maps.app.goo.gl/Q5bnNawJc1zDLeuy8'},
  {name:'Panoor', area:'Arayakool', phone:'+917306813576', map:'https://maps.app.goo.gl/NtoTUGjPjA3Kct659'},
  {name:'Kuthuparamba', area:'Kottayampoyil', phone:reception, map:'https://maps.app.goo.gl/phk3RJKniXHDALCTA'},
  {name:'Nadapuram', area:'Thuneri · Call before visiting', phone:'+916282088672', map:'https://www.google.com/maps/dir/?api=1&destination=Thuneri%2C%20Kerala', mapLabel:'Area directions'},
  {name:'Home Care', area:'Physiotherapy at your location', phone:reception, home:true},
];

const services = [
  ['disc','Intervertebral Disc Prolapse','1.webp','A physiotherapy assessment for disc-related symptoms and difficulty moving, with rehabilitation tailored to your daily activities.'],
  ['back','Low Back Pain','2.webp','Assessment of back discomfort and movement, with a rehabilitation plan built around your daily activities.'],
  ['neck','Cervical Spondylosis','3.webp','Physiotherapy for neck discomfort and stiffness, with attention to mobility and everyday function.'],
  ['knee','Knee Osteoarthritis','4.webp','Rehabilitation focused on knee mobility, strength and everyday tasks such as walking and using stairs.'],
  ['shoulder','Frozen Shoulder','5.webp','Assessment of shoulder stiffness and discomfort, with a plan to work on range of motion and arm function.'],
  ['elbow','Tennis Elbow','6.webp','Rehabilitation for elbow discomfort that affects gripping, lifting or repetitive tasks.'],
  ['heel','Plantar Fasciitis','7.webp','Assessment of heel pain and its impact on standing, walking and daily activity.'],
  ['sports','Sports Injury Rehabilitation','8.webp','Sport-specific rehabilitation focused on strength, movement and a gradual return to activity.'],
  ['stroke','Stroke Rehabilitation','9.webp','Neurological physiotherapy tailored to mobility and balance goals after a stroke.'],
  ['cp','Cerebral Palsy','10.webp','Physiotherapy adapted to each child’s movement, function and participation goals.'],
  ['bells','Bell’s Palsy','11.webp','Assessment and guided rehabilitation for difficulties with facial movement.'],
  ['home-care','Home Physiotherapy','home.webp','Arrange a home visit with the care team. Call to check availability in your area.'],
];

const reviews = [
  ['Jithin Manomohan','Described a welcoming clinic and therapists who personalised care for both him and his child.'],
  ['Akhila Antony','Praised the doctors’ kindness and reported improvement in pain after treatment.'],
  ['Parvathy Mohan','Described the staff as friendly and well trained, and noticed progress early in therapy.'],
];
