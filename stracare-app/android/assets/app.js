'use strict';

const paths = {
  home: '<path d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 21v-7h6v7"/>',
  activity: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
  pin: '<path d="M20 10c0 5-8 11-8 11s-8-6-8-11a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18m-9 3v5m-2.5-2.5h5"/>',
  star: '<path d="m12 3 2.7 5.7 6.3.9-4.5 4.4 1.1 6.3-5.6-3-5.6 3 1.1-6.3L3 9.6l6.3-.9Z"/>',
  share: '<circle cx="6" cy="12" r="3"/><circle cx="18" cy="5" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 10.5 6.8-4m-6.8 7 6.8 4"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 18 18 0 0 1-8-2.8 18 18 0 0 1-5.5-5.5 18 18 0 0 1-2.8-8A2 2 0 0 1 5.5 3h3a2 2 0 0 1 2 1.7l.6 3a2 2 0 0 1-.5 2L9.3 11a14 14 0 0 0 5.7 5.7l1.3-1.3a2 2 0 0 1 2-.5l3 .6a2 2 0 0 1 .7 1.4Z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10h.01"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  next: '<path d="m9 18 6-6-6-6"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  external: '<path d="M13 4h7v7m0-7-10 10m9-1v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h6"/>',
  route: '<path d="m21 3-6 18-3-9-9-3z"/>',
  chat: '<path d="M21 11.5a8.5 8.5 0 0 1-12.6 7.5L3 21l1.9-5.3A8.5 8.5 0 1 1 21 11.5Z"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  facebook: '<path d="M14 21v-8h3l.5-4H14V7.5c0-1 .3-1.5 1.5-1.5H18V3h-3.3C11.6 3 10 4.7 10 7.3V9H7v4h3v8"/>',
  instagram: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01"/>',
  shield: '<path d="m12 22-3-1.5a10 10 0 0 1-6-9V6l9-4 9 4v5.5a10 10 0 0 1-6 9z"/><path d="m8.5 12 2.4 2.5 4.6-5"/>',
};

const pages = [
  ['home','Home','home'], ['services','Services','activity'], ['branches','Branches','pin'],
  ['booking','Booking','calendar'], ['reviews','Reviews','star'], ['socials','Socials','share'],
  ['contact','Contact Us','phone'], ['info','App Info','info'],
];
const screen = document.querySelector('#screen');
const menu = document.querySelector('#menu');
const menuToggle = document.querySelector('#menu-toggle');
const menuClose = document.querySelector('#menu-close');

function icon(name) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
}

function title(heading, intro = '') {
  return `<div class="title"><h1>${heading}</h1>${intro ? `<p>${intro}</p>` : ''}</div>`;
}

function button(href, label, glyph, variant = '') {
  return `<a class="button ${variant}" href="${href}">${icon(glyph)}${label}</a>`;
}

function tile(glyph, variant = '') {
  return `<span class="tile ${variant}">${icon(glyph)}</span>`;
}

function linkCard(glyph, label, description, href) {
  return `<a class="link-card" href="${href}">${tile(glyph,'blue')}<span><strong>${label}</strong><span class="sub block">${description}</span></span>${icon('external')}</a>`;
}

function displayPhone(phone) {
  return phone.replace(/^(\+91)(\d{5})(\d{5})$/, '$1 $2 $3');
}

function whatsapp(phone) {
  return 'https://wa.me/' + phone.slice(1);
}

function serviceCard([slug, name, photo]) {
  return `<a class="service-card" href="#service/${slug}"><span class="photo"><img src="img/${photo}" alt="" loading="lazy"></span><span class="service-name">${name}${icon('next')}</span></a>`;
}

function home() {
  const featured = ['back', 'sports', 'knee', 'home-care'];
  const cards = featured.map(slug => services.find(([id]) => id === slug));
  return `<section class="hero">
      <img src="img/photo-home.webp" alt="">
      <h1>Move better.<br>Live better.</h1>
      <p>Physiotherapy and rehabilitation at a Stra Care clinic or in your home.</p>
      ${button('#booking','Book an appointment','calendar')}
    </section>
    <div class="actions">
      <a class="quick" href="#branches">${tile('pin')}Find a clinic</a>
      <a class="quick" href="#contact">${tile('phone','blue')}Contact us</a>
    </div>
    <section aria-labelledby="featured">
      <div class="section-row"><h2 id="featured">Our services</h2><a href="#services">View all${icon('next')}</a></div>
      <div class="service-grid featured-services">${cards.map(serviceCard).join('')}</div>
    </section>`;
}

function serviceDetail(service) {
  const [, name, photo, description] = service;
  return `<a class="button quiet small" href="#services">${icon('back')}All services</a>
    ${title(name)}<div class="photo detail-photo"><img src="img/${photo}" alt=""></div>
    <article class="card"><h2>About this service</h2><p class="body">${description}</p>
    ${button('#booking','Book an appointment','calendar')}</article>`;
}

function branchCard(branch) {
  return `<article class="card">
    <div class="card-head">${tile(branch.home ? 'home' : 'pin', branch.home ? 'blue' : '')}<div><h2>${branch.name}</h2><p class="sub">${branch.area}</p></div></div>
    <p class="contact-number">${displayPhone(branch.phone)}</p>
    <div class="branch-actions">
      ${button('tel:' + branch.phone,'Call','phone','quiet small')}
      ${button(whatsapp(branch.phone),'WhatsApp','chat','quiet small')}
      ${branch.map ? button(branch.map,'Directions','route','secondary small') : button('#booking','Book','calendar','secondary small')}
    </div></article>`;
}

const screens = {
  home,
  services: () => title('Services','Explore physiotherapy and rehabilitation services.') + `<div class="service-grid">${services.map(serviceCard).join('')}</div>`,
  branches: () => title('Branches','Find a clinic near you or arrange a home visit.') + `<div class="list">${branches.map(branchCard).join('')}</div>`,
  booking: () => title('Booking','Request a physiotherapy appointment.') + `
    <article class="card callout"><h2>Book online</h2><p class="body">Choose your clinic, preferred date and time on the public booking form. The clinic team will contact you to confirm.</p>
    ${button(bookingPage,'Open booking form','external')}</article>
    <div class="list">
      ${linkCard('phone','Book by phone',displayPhone(reception),'tel:' + reception)}
      ${linkCard('chat','Ask about Home Care','Check availability on WhatsApp',whatsapp(reception))}
      ${linkCard('pin','Choose a clinic','Call a clinic directly','#branches')}
    </div>`,
  reviews: () => `
    <section class="reviews-page" aria-labelledby="reviews-title">
      <header class="reviews-hero">
        <div class="reviews-hero-icon">${icon('chat')}</div>
        <h1 id="reviews-title">Patient reviews</h1>
        <p>Experiences shared by Stra Care patients and their families.</p>
        ${button(reviewsLink, 'Open Google Reviews', 'external', 'reviews-google')}
        <p class="reviews-location">${icon('pin')}Mahe / Azhiyur clinic</p>
      </header>
      <section class="reviews-featured" aria-labelledby="reviews-featured-title">
        <h2 id="reviews-featured-title">Featured feedback</h2>
        <div class="reviews-grid">${reviews.map(([name, summary]) => {
          const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('');
          return `<article class="review-card">
            <header class="review-card-header">
              <span class="review-avatar" aria-hidden="true">${initials}</span>
              <div>
                <h3>${name}</h3>
                <div class="review-stars"><span aria-hidden="true">★★★★★</span><span class="review-sr-only">5 out of 5 stars</span></div>
              </div>
            </header>
            <p>${summary}</p>
          </article>`;
        }).join('')}</div>
      </section>
      ${linkCard('external', 'Read the original reviews', 'Featured on the Stra Care website', site + '#testimonials')}
    </section>`,

  socials: () => title('Socials','Follow Stra Care and share your experience.') + `<div class="list">${socials.map(item => linkCard(...item)).join('')}</div>`,
  contact: () => title('Contact Us','Reach the Stra Care team for appointments and enquiries.') + `<div class="list">
    ${linkCard('phone','Reception',displayPhone(reception),'tel:' + reception)}
    ${linkCard('phone','Alternate phone','+91 90612 07871','tel:+919061207871')}
    ${linkCard('chat','WhatsApp',displayPhone(reception),whatsapp(reception))}
    ${linkCard('mail','Email','stracare555@gmail.com','mailto:stracare555@gmail.com')}
    ${linkCard('pin','Clinic contacts','Find phone numbers and directions','#branches')}
    </div>`,
  info: () => title('App Info') + `<article class="card callout"><div class="card-head"><span class="brand-mark"><img src="img/logo.png" alt=""></span><div><h2>Stra Care</h2><p class="sub">Android version 1.0.11</p></div></div><p class="body">Browse care services and find clinic contact details. Appointment requests are handled on the Stra Care booking site.</p></article>
    <div class="list">
    ${linkCard('shield','Privacy policy','Stra Care booking site',bookingPrivacy)}
    ${linkCard('external','Stra Care website','stracares.in',site)}
    <a class="link-card developer-link" href="https://cmfilings.com">
      <span class="developer-brand"><strong>App developer</strong><img src="img/cm-innovations.png" alt="CM" width="1000" height="500"></span>
      ${icon('external')}
    </a>
    </div>`,
};

function render() {
  const route = location.hash.slice(1) || 'home';
  const detail = route.startsWith('service/') && services.find(([slug]) => slug === route.slice(8));
  const current = detail ? 'services' : pages.some(([id]) => id === route) ? route : 'home';
  screen.innerHTML = detail ? serviceDetail(detail) : screens[current]();
  screen.scrollTop = 0;
  for (const link of document.querySelectorAll('[data-page]')) {
    if (link.dataset.page === current) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}

menuToggle.innerHTML = icon('menu');
menuClose.innerHTML = icon('close');
document.querySelector('#tabs').innerHTML = pages.slice(0,5).map(([id,label,glyph]) =>
  `<a class="tab" data-page="${id}" href="#${id}"><span class="tab-icon">${icon(glyph)}</span>${label}</a>`).join('');
document.querySelector('#all-pages').innerHTML = pages.map(([id,label,glyph]) =>
  `<a data-page="${id}" href="#${id}">${tile(glyph)}${label}</a>`).join('');

menuToggle.addEventListener('click', () => { menu.showModal(); menuToggle.setAttribute('aria-expanded','true'); });
menuClose.addEventListener('click', () => menu.close());
menu.addEventListener('close', () => menuToggle.setAttribute('aria-expanded','false'));
menu.addEventListener('click', event => {
  if (event.target === menu || event.target.closest('a')) menu.close();
});
window.addEventListener('hashchange', () => { render(); screen.focus({preventScroll:true}); });
render();
