(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const form = byId('preview-form');
  const fields = byId('preview-fields');
  const name = byId('child-name');
  const dedication = byId('dedication');
  const title = byId('preview-title');
  const message = byId('preview-dedication');
  const count = byId('count');
  const error = byId('preview-error');
  const clear = byId('clear-preview');
  const defaultTitle = 'Your Great Treasure Hunt';
  const defaultMessage = 'A little story. A whole world of possibility.';
  const graphemes = typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
  const displayLength = value => {
    let length = 0;
    for (const part of graphemes ? graphemes.segment(value) : value) length++;
    return length;
  };
  const updateCount = () => {
    count.textContent = `${displayLength(dedication.value)} / 240 characters`;
  };
  const clearError = () => {
    error.hidden = true;
    error.textContent = '';
    name.removeAttribute('aria-invalid');
    dedication.removeAttribute('aria-invalid');
  };
  const reject = (field, explanation) => {
    field.setAttribute('aria-invalid', 'true');
    error.hidden = false;
    error.textContent = explanation;
    field.focus();
  };
  const resetPreview = () => {
    form.reset();
    title.textContent = defaultTitle;
    message.textContent = defaultMessage;
    clearError();
    updateCount();
  };
  form.addEventListener('submit', event => {
    event.preventDefault();
    clearError();
    const firstName = name.value.trim();
    const note = dedication.value.trim();
    if (firstName.length > 300 || displayLength(firstName) > 30) {
      reject(name, 'Use a first name of 30 characters or fewer.');
      return;
    }
    if (dedication.value.length > 2400 || displayLength(dedication.value) > 240) {
      reject(dedication, 'Shorten the message to 240 characters or fewer.');
      return;
    }
    title.textContent = firstName ? `${firstName} and the Great Treasure Hunt` : defaultTitle;
    message.textContent = note || defaultMessage;
  });
  name.addEventListener('input', clearError);
  dedication.addEventListener('input', () => { clearError(); updateCount(); });
  clear.addEventListener('click', () => { resetPreview(); name.focus(); });
  // No editable fields or named parameters before the local preview initializes.
  fields.disabled = false;
  window.addEventListener('pagehide', resetPreview);
  window.addEventListener('pageshow', resetPreview);
})();
