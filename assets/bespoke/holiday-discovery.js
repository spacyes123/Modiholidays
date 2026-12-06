(() => {
  'use strict';

  const durations = [...document.querySelectorAll('[name="holiday-length"]')];
  const durationStatus = document.getElementById('duration-status');
  const allTours = document.getElementById('view-all-tours');

  function showDuration(selected) {
    for (const option of durations) {
      document.getElementById(option.getAttribute('aria-controls')).hidden = option !== selected;
    }
    const panel = document.getElementById(selected.getAttribute('aria-controls'));
    const count = panel.querySelectorAll('[data-tour]').length;
    const label = selected.nextElementSibling.textContent;
    durationStatus.textContent = count ? `${count} catalogue tours match ${label}.` : `Custom itineraries for ${label}.`;
    allTours.href = `/packages?days=${selected.value === '12' ? '12%2B' : selected.value}`;
  }

  for (const option of durations) {
    option.addEventListener('change', () => showDuration(option));
  }
  showDuration(durations.find(option => option.checked));

  const dialog = document.getElementById('discovery-enquiry');
  const form = document.getElementById('discovery-enquiry-form');
  const heading = document.getElementById('discovery-enquiry-title');
  const context = document.getElementById('discovery-enquiry-context');
  const choice = document.getElementById('discovery-choice');
  const dates = document.getElementById('discovery-dates');
  const travellers = document.getElementById('discovery-travellers');
  let selectedEnquiry;

  function showField(field, visible) {
    field.closest('label').hidden = !visible;
    field.disabled = !visible;
  }

  document.querySelectorAll('[data-enquiry]').forEach(link => {
    link.addEventListener('click', event => {
      if (!dialog.showModal || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      selectedEnquiry = link.dataset;
      const { kind, window: preferredWindow, destinations } = selectedEnquiry;

      form.reset();
      heading.textContent = link.textContent.trim();
      context.textContent = selectedEnquiry.enquiry;
      showField(choice, kind === 'window');
      choice.replaceChildren(new Option('Flexible', ''));
      for (const destination of (destinations || '').split('|').filter(Boolean)) {
        choice.add(new Option(destination, destination));
      }
      showField(dates, kind === 'package' || kind === 'group');
      dates.value = preferredWindow || '';
      showField(travellers, kind === 'window' || kind === 'group');
      travellers.required = kind === 'group';
      travellers.closest('label').querySelector('span').hidden = travellers.required;
      dialog.showModal();
    });
  });

  dialog.querySelector('.discovery-close').addEventListener('click', () => dialog.close());
  form.addEventListener('submit', event => {
    event.preventDefault();
    const { enquiry, destination, duration, durations: lengths } = selectedEnquiry;
    const preferredDestination = choice.disabled ? destination : choice.value;
    const preferredDuration = duration || (preferredDestination && lengths?.split('|')[choice.selectedIndex - 1]);
    const details = [enquiry];
    if (preferredDestination) details.push(`Preferred destination: ${preferredDestination}.`);
    else if (!choice.disabled) details.push('Preferred destination: Flexible.');
    if (preferredDuration) details.push(`Trip duration: ${preferredDuration}.`);
    else if (!choice.disabled && selectedEnquiry.durations) details.push('Trip duration: Flexible.');
    if (!dates.disabled && dates.value.trim()) details.push(`Preferred travel dates: ${dates.value.trim()}.`);
    if (!travellers.disabled && travellers.value) details.push(`Travellers: ${travellers.value}.`);

    const configured = String(window.MODI_HOLIDAYS_CONFIG?.whatsappNumber || '');
    const number = /^[1-9]\d{9,14}$/.test(configured) ? configured : '917666018401';
    const url = `https://wa.me/${number}?text=${encodeURIComponent(details.join('\n'))}`;
    dialog.close();
    location.assign(url);
  });
})();
