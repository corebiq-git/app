'use strict';

const site = 'https://stracares.in/';
const bookingPage = 'https://app.corebiq.com/p1/stracare/modules/crm/public-booking/public-booking.html';
const bookingPrivacy = 'https://app.stracares.in/policy.html';
const reception = '+919744902555';
const reviewsLink = 'https://www.google.com/maps?cid=1338525241278852558';
const socials = [
  ['facebook', 'Facebook', '@Stracare.physio', 'https://www.facebook.com/share/1EA3Qyqv1v/'],
  ['instagram', 'Instagram', '@Stracare.physio', 'https://www.instagram.com/stracare.physio?utm_source=qr&xtok=MXd0OHIwdWhseGo3ZQ=='],
  ['star', 'Google Reviews', 'Stra Care · Mahe / Azhiyur', reviewsLink],
];

const branches = [
  {name:'Mahe', area:'NH 66, Azhiyur', phone:'+918590243951', map:'https://share.google/qbLbvjfxlNnma5Kjh'},
  {name:'Chokli', area:'Pallikkuni', phone:'+917306962564', map:'https://share.google/F4QipB5YtC61vW9Re'},
  {name:'Panoor', area:'Arayakool', phone:'+917306813576', map:'https://share.google/zT86Hcs3fATbvKi44'},
  {name:'Kuthuparamba', area:'Kottayampoyil', phone:reception, map:'https://share.google/7gSYBJj5fc1QruPum'},
  {name:'Nadapuram', area:'Thuneri · Call before visiting', phone:'+916282088672', map:'https://share.google/MrrZXpxltzwijV8hN'},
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
  {
    "name": "Jithin Manomohan (Jin)",
    "initials": "JM",
    "role": "Local Guide",
    "quote": "My child and I are both undergoing physiotherapy at this clinic, and we've had a wonderful experience. The clinic is clean and modern, with a welcoming atmosphere. The therapists are friendly, knowledgeable, and professional. They've been great at understanding our individual needs and customising treatment plans. Their expertise and gentle approach make the sessions comfortable and effective."
  },
  {
    "name": "Akhila Antony",
    "initials": "AA",
    "role": "Reviewer",
    "quote": "I got a better treatment and a fastest pain relief. The doctors were so kind and understanding. Definitely I will recommend others to choose Stra Care for their physiotherapy treatment."
  },
  {
    "name": "parvathy mohan",
    "initials": "PM",
    "role": "Reviewer",
    "quote": "A very nice physiotherapy centre in the near by area. All the staffs are well trained and friendly. Visible changes in 1 week of therapy itself."
  }
];
