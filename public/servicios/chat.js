(() => {
  const launcher = document.querySelector('[data-kia-chat-launcher]');
  const panel = document.querySelector('[data-kia-chat-panel]');
  const closeButton = document.querySelector('[data-kia-chat-close]');
  const body = document.querySelector('[data-kia-chat-body]');
  const form = document.querySelector('[data-kia-chat-form]');
  const input = document.querySelector('[data-kia-chat-input]');
  const sendButton = document.querySelector('[data-kia-chat-send]');
  const quickActions = document.querySelector('[data-kia-quick-actions]');
  const bookButton = document.querySelector('[data-kia-book]');
  const privacyConsent = document.querySelector('[data-kia-privacy-consent]');
  const privacyNotice = document.querySelector('[data-kia-privacy-notice]');

  if (!launcher || !panel || !closeButton || !body || !form || !input || !sendButton) return;

  const messages = [];
  let sending = false;
  let typingNode = null;
  let previousFocus;
  let previousOverflow;
  let bookingForm;
  let draft = {};
  bookButton.addEventListener('click', () => request('availability'));

  launcher.addEventListener('click', openChat);
  closeButton.addEventListener('click', closeChat);

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && panel.classList.contains('open')) closeChat();
  });

  form.addEventListener('submit', event => {
    event.preventDefault();
    sendUserMessage(input.value);
  });

  if (privacyConsent) {
    privacyConsent.addEventListener('change', () => {
      if (!privacyConsent.checked) {
        bookingForm?.remove();
        draft = {};
      }
      updateConsentState();
    });
  }

  input.addEventListener('input', () => {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 110) + 'px';
  });

  input.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      form.requestSubmit();
    }
  });

  document.querySelectorAll('[data-kia-quick]').forEach(button => {
    button.addEventListener('click', () => {
      sendUserMessage(button.dataset.kiaQuick || button.textContent);
    });
  });

  function openChat() {
    previousFocus = document.activeElement;
    previousOverflow = document.body.style.overflow;
    panel.classList.add('open');
    panel.setAttribute('aria-hidden', 'false');
    launcher.setAttribute('aria-expanded', 'true');
    launcher.hidden = true;
    document.body.style.overflow = 'hidden';
    closeButton.focus();
    scrollToBottom();
    track('services_ai_chat_open');
    updateConsentState();
  }

  function closeChat() {
    panel.classList.remove('open');
    panel.setAttribute('aria-hidden', 'true');
    launcher.setAttribute('aria-expanded', 'false');
    launcher.hidden = false;
    document.body.style.overflow = previousOverflow;
    (previousFocus?.isConnected ? previousFocus : launcher).focus();
  }

  function sendUserMessage(rawText) {
    const text = String(rawText || '').trim().slice(0, 1200);
    if (text) request('question', text);
  }

  async function request(action, text = '', booking) {
    if (sending) return;
    if (!privacyConsent.checked) {
      privacyNotice.classList.add('needs-attention');
      privacyConsent.focus();
      return;
    }
    quickActions.hidden = true;
    if (text) {
      input.value = '';
      input.style.height = 'auto';
      addMessage('user', text, true);
    }
    if (bookingForm?.isConnected) {
      draft = Object.fromEntries(new FormData(bookingForm));
      bookingForm.remove();
    }
    setSending(true);
    showTyping();
    try {
      const response = await fetch('/api/services/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: messages.slice(-12), privacyConsent: true,
          ...(action === 'availability' ? { action } : {}),
          ...(action === 'book' ? {
            action, confirmed: true, booking,
            assistantReferral: window.kreateiaAssistantReferral?.() || undefined,
          } : {}),
        }),
        signal: AbortSignal.timeout(30000),
      });
      const data = await response.json().catch(() => ({}));
      removeTyping();
      if (!response.ok || !data.ok) {
        if (action === 'book' && response.status === 400) body.appendChild(bookingForm);
        throw new Error(data.error || 'No se pudo completar la consulta.');
      }
      addMessage('assistant', data.reply, !data.action);
      if (data.action?.type === 'availability') renderBooking(data.action.days);
      if (data.action?.type === 'booking') {
        draft = {};
        bookingForm = null;
        track('conversion', {
          send_to: 'AW-18195089658/VFp1CNTdqbwcEPqRjORD',
          source: 'services_ai_booking',
        });
      }
    } catch (error) {
      removeTyping();
      const fallback = action === 'book'
        ? 'No hemos podido verificar la reserva. Antes de repetirla, consulta tu correo o contacta con el equipo.'
        : 'No he podido conectar. Puedes escribirnos por WhatsApp al 614 403 913.';
      addMessage('system', error instanceof TypeError || error.name === 'TimeoutError' ? fallback : error.message, false);
      const link = document.createElement('a');
      link.href = 'https://wa.me/34614403913';
      link.textContent = 'Abrir WhatsApp';
      link.className = 'kia-contact-link';
      body.appendChild(link);
      scrollToBottom();
    } finally {
      setSending(false);
    }
  }

  function addMessage(role, text, includeInHistory) {
    const row = document.createElement('div');
    row.className = `kia-message-row ${role}`;

    if (role === 'assistant') {
      const avatar = document.createElement('span');
      avatar.className = 'kia-message-dot';
      avatar.textContent = 'K';
      avatar.setAttribute('aria-hidden', 'true');
      row.appendChild(avatar);
    }

    const node = document.createElement('div');
    node.className = `kia-message ${role}`;
    const pieces = text.split(/(https:\/\/kreateia\.com\/[a-zA-Z0-9?=/#_-]*)/g);
    pieces.forEach((piece, index) => {
      if (index % 2 === 0) return node.append(piece);
      const a = document.createElement('a');
      a.href = piece;
      a.textContent = piece;
      a.target = '_blank';
      a.rel = 'noopener';
      node.append(a);
    });
    row.appendChild(node);
    body.appendChild(row);

    if (includeInHistory && (role === 'user' || role === 'assistant')) {
      messages.push({ role, content: text });
      if (messages.length > 12) messages.splice(0, messages.length - 12);
    }

    scrollToBottom();
  }

  function showTyping() {
    removeTyping();
    const row = document.createElement('div');
    row.className = 'kia-message-row assistant';

    const avatar = document.createElement('span');
    avatar.className = 'kia-message-dot';
    avatar.textContent = 'K';
    avatar.setAttribute('aria-hidden', 'true');

    typingNode = document.createElement('div');
    typingNode.className = 'kia-message kia-typing';
    typingNode.setAttribute('aria-label', 'El asistente está escribiendo');
    typingNode.innerHTML = '<i></i><i></i><i></i>';
    row.appendChild(avatar);
    row.appendChild(typingNode);
    typingNode = row;
    body.appendChild(row);
    scrollToBottom();
  }

  function removeTyping() {
    if (typingNode) typingNode.remove();
    typingNode = null;
  }

  function renderBooking(days) {
    if (!days?.length) return;
    const fields = document.createElement('form');
    fields.className = 'kia-booking';
    fields.innerHTML = `
      <label>Día<select name="date" required></select></label>
      <label>Hora peninsular<select name="time" required></select></label>
      <label>Nombre<input name="name" autocomplete="name" minlength="2" maxlength="80" required></label>
      <label>Teléfono<input name="phone" type="tel" autocomplete="tel" maxlength="23" required></label>
      <label class="wide">Correo electrónico<input name="email" type="email" autocomplete="email" maxlength="160" required></label>
      <label class="wide">Empresa (opcional)<input name="company" autocomplete="organization" maxlength="120"></label>
      <label class="wide">Motivo de la llamada<textarea name="topic" rows="2" minlength="4" maxlength="700" required></textarea></label>
      <button class="kia-book wide" type="submit">Confirmar llamada gratuita</button>
      <button type="button" class="wide kia-cancel">Volver al chat</button>`;
    const { date, time } = fields.elements;
    const shortDate = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
    days.forEach(day => date.add(new Option(shortDate.format(new Date(day.date)), day.date)));
    function updateTimes() {
      const day = days.find(d => d.date === date.value);
      time.replaceChildren(new Option('Elige hora', ''), ...day.slots.map(slot => new Option(slot.time, slot.time)));
    }
    date.addEventListener('change', updateTimes);
    updateTimes();
    for (const key of ['name', 'phone', 'email', 'company', 'topic']) {
      fields.elements.namedItem(key).value = draft[key] || '';
    }
    fields.addEventListener('submit', event => {
      event.preventDefault();
      request('book', '', Object.fromEntries(new FormData(fields)));
    });
    fields.querySelector('.kia-cancel').onclick = () => {
      fields.remove();
      draft = {};
      updateConsentState();
      input.focus();
    };
    bookingForm = fields;
    body.appendChild(fields);
    body.scrollTop += fields.getBoundingClientRect().top - body.getBoundingClientRect().top - 12;
  }

  function setSending(value) {
    sending = value;
    updateConsentState();
  }

  function updateConsentState() {
    const accepted = Boolean(privacyConsent?.checked);
    privacyConsent.disabled = sending;
    form.hidden = Boolean(bookingForm?.isConnected);
    bookButton.hidden = form.hidden;
    bookButton.disabled = sending;
    input.disabled = sending || !accepted;
    sendButton.disabled = sending || !accepted;
    document.querySelectorAll('[data-kia-quick]').forEach(button => {
      button.disabled = sending || !accepted;
    });
    privacyNotice?.classList.toggle('accepted', accepted);
    if (accepted) privacyNotice?.classList.remove('needs-attention');
    input.placeholder = accepted
      ? 'Escribe tu consulta...'
      : 'Acepta el aviso de privacidad';
  }

  function scrollToBottom() {
    body.scrollTop = body.scrollHeight;
  }

  function track(name, params = {}) {
    if (typeof window.gtag === 'function') {
      window.gtag('event', name, {
        page_location: window.location.href,
        transport_type: 'beacon',
        ...params,
      });
    }
  }

  updateConsentState();
})();
