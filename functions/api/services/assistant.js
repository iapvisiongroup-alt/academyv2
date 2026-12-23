const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const ALLOWED_TIMES = ['10:00', '12:00', '17:00', '19:00'];
const MAX_MESSAGES = 12;
const MAX_TOTAL_CHARS = 8000;
const MAX_BODY_BYTES = 32_000;
const MAX_BOOKINGS_PER_IP_DAY = 2;
const MAX_CHAT_REQUESTS_PER_WINDOW = 20;
const CHAT_RATE_WINDOW_SECONDS = 5 * 60;
const PRIVACY_POLICY_VERSION = '2026-12-15';
const INTERNAL_BOOKING_EMAIL = 'empresas@kreateia.com';
const ANNUAL_GROUP_START = '2026-09-11';
const ANNUAL_GROUP_END = '2027-06-25';
const ANNUAL_GROUP_TIMES = new Set(['17:00', '19:00']);

const NATIONAL_HOLIDAYS = {
  '2026-01-01': 'Año Nuevo',
  '2026-01-06': 'Epifanía del Señor',
  '2026-04-03': 'Viernes Santo',
  '2026-05-01': 'Fiesta del Trabajo',
  '2026-08-15': 'Asunción de la Virgen',
  '2026-10-12': 'Fiesta Nacional de España',
  '2026-11-01': 'Todos los Santos',
  '2026-12-06': 'Día de la Constitución',
  '2026-12-08': 'Inmaculada Concepción',
  '2026-12-25': 'Navidad',
  '2027-01-01': 'Año Nuevo',
  '2027-01-06': 'Epifanía del Señor',
  '2027-03-26': 'Viernes Santo',
  '2027-05-01': 'Fiesta del Trabajo',
  '2027-08-15': 'Asunción de la Virgen',
  '2027-10-12': 'Fiesta Nacional de España',
  '2027-11-01': 'Todos los Santos',
  '2027-12-06': 'Día de la Constitución',
  '2027-12-08': 'Inmaculada Concepción',
  '2027-12-25': 'Navidad',
};

const CATALOG = {
  contact: 'Estamos en C/ Lino León Martínez, 6B, Torre Pacheco (Murcia). Abrimos de lunes a jueves, de 10 a 14 y de 17 a 20 h. Viernes, sábado y domingo cerrado. Teléfono y WhatsApp: 614 403 913. Email: empresas@kreateia.com.',
  services: 'Creamos software a medida, webs y tiendas online, integramos catálogos por API y automatizamos tareas. También trabajamos SEO, campañas, fotos de producto y vídeos para redes. Atendemos en Murcia y en remoto en toda España. La consulta inicial es gratuita y presupuestamos según el proyecto. https://kreateia.com/servicios/',
  automation: 'Reservas IA atiende por teléfono y WhatsApp y automatiza citas. También desarrollamos agentes internos y conectamos aplicaciones, tiendas y catálogos por API. ¿Qué proceso quieres automatizar?',
  media: 'Producimos fotografía de producto, vídeos publicitarios y contenido para redes. ¿Qué producto o servicio quieres mostrar y en qué canal?',
  courses: 'En Torre Pacheco puedes empezar con IA desde Cero (69 €) o cursar el programa anual (890 €, una clase semanal de unas 3 horas). También tenemos cursos por Zoom y formación para equipos. ¿Qué te interesa aprender?',
  classroom: 'Presenciales: IA desde Cero 69 €, Negocios Locales 129 €, Marketing y Redes 129 €, Imagen y Fotografía 169 €, Vídeo 189 €, Automatización 249 €, Agentes 299 €, Gana Dinero con IA 159 € y Programación con Codex y Claude 490 € (6 h, suscripciones aparte). https://kreateia.com/cursos/',
  games: 'Creación de videojuegos con IA es un curso independiente en Torre Pacheco: 8 clases presenciales por 690 € en total. No está incluido en el programa anual. https://kreateia.com/cursos/videojuegos-ia/',
  online: 'Por Zoom: Diagnóstico IA (30 min, 6,90 €), Express (2 h, 149 €), Creador (4 h, 299 €) y Profesional (6 h, 490 €). https://kreateia.com/?page=academy',
  training: 'Para empresas ofrecemos media jornada desde 690 € y programa completo desde 1.190 €. ¿Cuántas personas sois y qué tareas queréis mejorar?',
  studio: 'En «Genera tu contenido» puedes iniciar sesión en KreateIA Studio. Usa KreateImage para fotos, KreateVideo para vídeo, KreateMusic para música y KreateEdit para montar tus clips. Las generaciones consumen créditos. https://kreateia.com/?page=image',
};

const SYSTEM_PROMPT = `Eres KIRA, asistente de KreateIA. Responde en español claro y breve, sin Markdown.
Solo responde sobre la empresa, sus cursos, servicios y Studio con estos datos:
${Object.values(CATALOG).join('\n')}
No inventes precios, plazos, plazas ni resultados. No pidas credenciales, datos de pago ni datos personales.
No tienes acceso a cuentas ni puedes confirmar, cambiar o cancelar citas. Para hablar con el equipo indica el botón «Reservar llamada gratuita». Las llamadas no son matrículas ni reservas de clases.
Si falta información ofrece contacto por WhatsApp al 614 403 913.`;

function normalize(text) {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function catalogAnswer(text) {
  if (/video\s*juego|crear (un )?juego/.test(text)) return CATALOG.games;
  if (/donde est|direccion|ubicacion|horario|telefono|contacto|correo|abri|cerrad|whatsapp|como llegar/.test(text)) return CATALOG.contact;
  if (/studio|saas|credito|kreate(image|video|music|edit)|generar|iniciar sesion/.test(text)) return CATALOG.studio;
  if (/formacion.*empresa|curso.*(empresa|equipo)/.test(text)) return CATALOG.training;
  if (/zoom|online|distancia/.test(text)) return CATALOG.online;
  if (/presencial|codex|claude|programacion/.test(text)) return CATALOG.classroom + ' ' + CATALOG.games;
  if (/curso|academia|aprend|formacion|clase|anual/.test(text)) return CATALOG.courses;
  if (/automat|reservas ia|agente|chatbot|api|catalogo/.test(text)) return CATALOG.automation;
  if (/fotos?|audiovisual|video|redes/.test(text)) return CATALOG.media;
  if (/servicio|web|seo|marketing|empresa|presupuesto|software|apps?|publicidad|clientes/.test(text)) return CATALOG.services;
  return 'Puedo orientarte sobre servicios para empresas, cursos y KreateIA Studio. Para una consulta más concreta, reserva una llamada gratuita o escribe al 614 403 913.';
}

export async function onRequest(context) {
  const { request, env } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS });
  }

  if (request.method === 'GET') {
    return json({
      ok: true,
      service: 'KIRA CHAT',
      geminiConfigured: Boolean(env.GEMINI_API_KEY),
      workersAIConfigured: Boolean(env.AI?.run),
      firebaseConfigured: Boolean(
        env.FIREBASE_PROJECT_ID
        && env.FIREBASE_CLIENT_EMAIL
        && env.FIREBASE_PRIVATE_KEY
      ),
      mailConfigured: Boolean(env.GMAIL_SENDER),
    });
  }

  if (request.method !== 'POST') {
    return json({ ok: false, error: 'Método no permitido.' }, 405);
  }

  try {
    const rateLimit = await checkEdgeRateLimit(
      context,
      request.headers.get('CF-Connecting-IP') || 'unknown',
      'services-chat',
      MAX_CHAT_REQUESTS_PER_WINDOW,
      CHAT_RATE_WINDOW_SECONDS
    );
    if (!rateLimit.allowed) {
      return json({
        ok: false,
        error: 'Has enviado demasiados mensajes seguidos. Espera unos minutos antes de continuar.',
      }, 429, {
        'Retry-After': String(rateLimit.retryAfter),
      });
    }

    const contentLength = Number(request.headers.get('Content-Length') || 0);
    if (contentLength > MAX_BODY_BYTES) {
      return json({ ok: false, error: 'La conversación es demasiado grande.' }, 413);
    }


    const body = await request.json().catch(() => null);
    if (body?.privacyConsent !== true) {
      return json({
        ok: false,
        error: 'Debes aceptar el aviso de privacidad antes de utilizar KIRA CHAT.',
      }, 400);
    }

    const messages = sanitizeMessages(body?.messages);
    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    const question = normalize(lastUserMessage(messages));
    const wantsCall = /agendar|concertar|pedir cita|reservar (una )?(llamada|cita|reunion)|reunirnos|disponibilidad para (una )?llamada|quiero que me llam/.test(question);
    if (body.action === 'book' || body.action === 'availability' || (!body.action && wantsCall)) {
      requireEnv(env, ['FIREBASE_PROJECT_ID', 'FIREBASE_CLIENT_EMAIL', 'FIREBASE_PRIVATE_KEY']);
      if (body.action === 'book') {
        if (body.confirmed !== true) throw badRequest('Confirma los datos antes de reservar.');
        const result = await createServiceBooking(env, ip, body.booking || {}, {
          privacyConsentAt: new Date().toISOString(),
          assistantReferral: ['ChatGPT', 'Gemini', 'Copilot', 'Perplexity', 'Claude'].includes(body.assistantReferral)
            ? body.assistantReferral : '',
          conversation: messages,
        });
        if (!result.ok) return json(result, 409);
        queueBookingEmails(context, env, result.notification, result.accessToken);
        const { date, time } = result.booking;
        return json({
          ok: true,
          reply: `Llamada confirmada para el ${formatSpanishDate(date)} a las ${time} (hora peninsular). Nuestro equipo te llamará al teléfono indicado.`,
          action: { type: 'booking', booking: result.booking },
        });
      }
      const { days, timezone } = await getAvailability(env, 21);
      return json({
        ok: true,
        reply: days.length ? 'Elige día y hora para la llamada. Horario peninsular español.' : 'No hay horas libres en las próximas tres semanas. Escríbenos al 614 403 913.',
        action: { type: 'availability', timezone, days },
      });
    }
    if (!question) throw badRequest('Escribe un mensaje para continuar.');
    if (env.GEMINI_API_KEY) {
      try {
        const response = await callGemini(env.GEMINI_API_KEY, String(env.GEMINI_MODEL || 'gemini-flash-lite-latest').trim(), {
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: messages.map(message => ({
            role: message.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: message.content }],
          })),
          generationConfig: { temperature: 0.2, maxOutputTokens: 700 },
        });
        const reply = extractText(response?.candidates?.[0]?.content);
        if (reply) return json({ ok: true, reply });
      } catch {
        console.warn('KIRA: Gemini no disponible');
      }
    }
    if (env.AI?.run) {
      try {
        const answer = await env.AI.run('@cf/meta/llama-3.2-3b-instruct', {
          messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...messages.slice(-8)],
          temperature: 0.2,
          max_tokens: 320,
        });
        const reply = (answer?.response || answer?.choices?.[0]?.message?.content)?.trim();
        if (reply) return json({ ok: true, reply, source: 'workers-ai' });
      } catch (error) {
        console.warn('KIRA: Workers AI no disponible', error.name, /^\d+/.exec(error.message)?.[0]);
      }
    }
    return json({ ok: true, reply: catalogAnswer(question), source: 'catalog' });
  } catch (error) {
    if (error.status === 400) return json({ ok: false, error: error.message }, 400);
    console.error('KIRA: error de agenda', error?.message);
    return json({ ok: false, error: 'No se pudo comprobar la agenda. Contacta con el equipo por WhatsApp al 614 403 913.' }, 503);
  }
}

async function callGemini(apiKey, model, payload) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(12000),
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    console.error(JSON.stringify({
      event: 'gemini_api_error',
      status: response.status,
      message: data?.error?.message || 'unknown',
    }));
    throw new Error('No se pudo consultar Gemini.');
  }

  return data;
}

async function getAvailability(env, daysToShow) {
  const accessToken = await getFirebaseAccessToken(env);
  const today = madridToday();
  const dates = [];

  for (let offset = 0; offset < daysToShow; offset++) {
    dates.push(addDays(today, offset));
  }

  const slotIds = [];
  const blockIds = [];

  dates.forEach(date => {
    blockIds.push(`${date}_day`);
    ALLOWED_TIMES.forEach(time => {
      const id = slotDocId(date, time);
      slotIds.push(id);
      blockIds.push(id);
    });
  });

  const [slotMap, blockMap] = await Promise.all([
    batchGetDocuments(env, accessToken, 'academy_slots', slotIds),
    batchGetDocuments(env, accessToken, 'academy_availability_blocks', blockIds),
  ]);

  const days = dates.map(date => {
    const weekday = weekdayForDate(date);
    const holiday = NATIONAL_HOLIDAYS[date] || '';
    const dayBlock = activeBlock(blockMap[`${date}_day`]);
    const slots = ALLOWED_TIMES.map(time => {
      const slotId = slotDocId(date, time);
      const occupied = activeSlot(slotMap[slotId]);
      const slotBlock = activeBlock(blockMap[slotId]);
      const unavailable = weekday === 5 || weekday === 0
        || weekday === 6
        || Boolean(holiday)
        || Boolean(dayBlock)
        || Boolean(slotBlock)
        || Boolean(occupied)
        || isPastMadridSlot(date, time)
        || isAnnualGroupSlot(date, time);

      return { time, available: !unavailable };
    });

    return {
      date,
      label: formatSpanishDate(date),
      slots: slots.filter(slot => slot.available),
    };
  }).filter(day => day.slots.length);

  return {
    ok: true,
    timezone: 'Europe/Madrid',
    days: days.slice(0, 8),
  };
}

async function createServiceBooking(env, ip, args, privacyContext = {}) {
  const booking = validateBookingArgs(args);
  const conversationSummary = cleanText(booking.topic, 700);
  const conversationExcerpt = buildConversationExcerpt(privacyContext.conversation);

  if ([0, 5, 6].includes(weekdayForDate(booking.date))) {
    return { ok: false, error: 'Ese día no está disponible.' };
  }
  if (NATIONAL_HOLIDAYS[booking.date]) {
    return { ok: false, error: `Ese día es festivo: ${NATIONAL_HOLIDAYS[booking.date]}.` };
  }
  if (isPastMadridSlot(booking.date, booking.time)) {
    return { ok: false, error: 'Ese horario ya ha pasado.' };
  }
  if (isAnnualGroupSlot(booking.date, booking.time)) {
    return { ok: false, error: 'Ese horario está reservado para formación.' };
  }

  const latestAllowed = addDays(madridToday(), 42);
  if (booking.date > latestAllowed) {
    return { ok: false, error: 'Solo se pueden reservar llamadas dentro de los próximos 42 días.' };
  }

  const accessToken = await getFirebaseAccessToken(env);
  const slotId = slotDocId(booking.date, booking.time);
  const dayBlockPath = collectionDocPath(env, 'academy_availability_blocks', `${booking.date}_day`);
  const slotBlockPath = collectionDocPath(env, 'academy_availability_blocks', slotId);
  const slotPath = collectionDocPath(env, 'academy_slots', slotId);

  const ipHash = await sha256(`${ip}|${madridToday()}`);
  const limitId = `${madridToday()}_${ipHash.slice(0, 32)}`;
  const limitPath = collectionDocPath(env, 'service_booking_limits', limitId);

  // The slot and both manual blocks must still match when the booking commits.
  const paths = [dayBlockPath, slotBlockPath, slotPath, limitPath];
  const response = await fetch(`${firestoreBase(env)}:batchGet`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ documents: paths, newTransaction: { readWrite: {} } }),
  });
  if (!response.ok) throw new Error('No se pudo verificar el horario.');
  const rows = await response.json();
  const transaction = rows.find(row => row.transaction)?.transaction;
  if (!transaction) throw new Error('No se pudo iniciar la reserva.');
  let committed = false;
  try {
    const docs = paths.map(path => {
      const row = rows.find(row => row.found?.name === path || row.missing === path);
      if (!row) throw new Error('La comprobación de la agenda está incompleta.');
      return row.found;
    });
    const [dayBlockDoc, slotBlockDoc, slotDoc, limitDoc] = docs;
    if (activeBlock(dayBlockDoc)) return { ok: false, error: 'Ese día está bloqueado.' };
    if (activeBlock(slotBlockDoc)) return { ok: false, error: 'Ese horario está bloqueado.' };
    if (activeSlot(slotDoc)) return { ok: false, error: 'Ese horario acaba de ser reservado. Elige otro.' };
    const result = await saveBooking({ env, accessToken, transaction, booking, slotId, slotPath, slotDoc,
      limitPath, limitDoc, conversationSummary, conversationExcerpt, privacyContext });
    committed = result.ok;
    return result;
  } finally {
    if (!committed) {
      await fetch(`${firestoreBase(env)}:rollback`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ transaction }),
      }).catch(() => {});
    }
  }
}

async function saveBooking({ env, accessToken, transaction, booking, slotId, slotPath, slotDoc,
  limitPath, limitDoc, conversationSummary, conversationExcerpt, privacyContext }) {
  const limitData = limitDoc ? fromFields(limitDoc.fields || {}) : {};
  const currentCount = Number(limitData.count || 0);

  if (currentCount >= MAX_BOOKINGS_PER_IP_DAY) {
    return {
      ok: false,
      error: 'Se ha alcanzado el límite de reservas de hoy. Contacta por WhatsApp al 614 403 913.',
    };
  }

  const now = new Date();
  const bookingId = `service_${crypto.randomUUID()}`;
  const bookingPath = collectionDocPath(env, 'private_academy_bookings', bookingId);
  const bookingData = {
    id: bookingId,
    bookingId,
    uid: '',
    customerUid: '',
    email: booking.email,
    customerEmail: booking.email,
    studentName: booking.name,
    contactPhone: booking.phone,
    company: booking.company,
    courseId: 'service-call',
    courseName: 'Llamada de diagnóstico KreateIA',
    serviceType: 'Servicios IA',
    classNumber: 1,
    totalClasses: 1,
    date: booking.date,
    time: booking.time,
    slotId,
    timezone: 'Europe/Madrid',
    status: 'booked',
    internalStatus: 'new_service_lead',
    teamMail: 'pending',
    clientMail: 'pending',
    notes: booking.topic,
    ...(privacyContext.assistantReferral ? { assistantReferral: privacyContext.assistantReferral } : {}),
    conversationSummary,
    conversationExcerpt,
    privacyConsent: true,
    privacyConsentAt: privacyContext.privacyConsentAt || new Date().toISOString(),
    privacyPolicyVersion: PRIVACY_POLICY_VERSION,
    source: 'services_ai_chat',
    createdAt: now,
    createdAtIso: now.toISOString(),
    updatedAt: now,
    updatedAtIso: now.toISOString(),
  };

  const slotData = {
    id: slotId,
    date: booking.date,
    time: booking.time,
    status: 'booked',
    uid: '',
    email: booking.email,
    courseId: 'service-call',
    courseName: 'Llamada de diagnóstico KreateIA',
    classNumber: 1,
    bookingId,
    source: 'services_ai_chat',
    createdAt: now,
    createdAtIso: now.toISOString(),
  };

  const limitWrite = {
    update: {
      name: limitPath,
      fields: toFields({
        count: currentCount + 1,
        date: madridToday(),
        updatedAt: now,
      }),
    },
    currentDocument: limitDoc
      ? { updateTime: limitDoc.updateTime }
      : { exists: false },
  };

  try {
    await commitWrites(env, accessToken, [
      { update: { name: slotPath, fields: toFields(slotData) },
        currentDocument: slotDoc ? { updateTime: slotDoc.updateTime } : { exists: false } },
      createWrite(bookingPath, bookingData),
      limitWrite,
    ], transaction);
  } catch (error) {
    if (String(error?.message || '').includes('ABORTED')
      || String(error?.message || '').includes('FAILED_PRECONDITION')
      || String(error?.message || '').includes('ALREADY_EXISTS')) {
      return { ok: false, error: 'Ese horario acaba de ser reservado. Elige otro.' };
    }
    throw error;
  }

  return {
    ok: true,
    booking: {
      id: bookingId,
      date: booking.date,
      time: booking.time,
      timezone: 'Europe/Madrid',
      name: booking.name,
    },
    accessToken,
    notification: {
      bookingId,
      name: booking.name,
      company: booking.company,
      phone: booking.phone,
      email: booking.email,
      topic: conversationSummary,
      assistantReferral: privacyContext.assistantReferral,
      conversationExcerpt,
      date: booking.date,
      time: booking.time,
      timezone: 'Europe/Madrid',
    },
  };
}

function queueBookingEmails(context, env, booking, accessToken) {
  // A mail failure cannot roll back a confirmed call or trigger a duplicate booking.
  const task = notifyBooking(env, booking, accessToken).catch(() => {
    console.error('service_booking_status_error', booking.bookingId);
  });
  if (typeof context.waitUntil === 'function') context.waitUntil(task);
}

async function notifyBooking(env, booking, accessToken) {
  const status = { teamMail: 'failed', clientMail: 'failed' };
  try {
    requireEnv(env, ['GMAIL_SENDER']);
    const gmailToken = await getGmailDelegatedToken(env);
    const messages = {
      teamMail: buildInternalBookingEmail(env.GMAIL_SENDER, booking),
      clientMail: buildCustomerBookingEmail(env.GMAIL_SENDER, booking),
    };
    await Promise.allSettled(Object.entries(messages).map(async ([key, message]) => {
      await sendGmail(gmailToken, message);
      status[key] = 'sent';
    }));
  } finally {
    if (Object.values(status).includes('failed')) {
      console.error('service_booking_email_error', booking.bookingId, status);
    }
    const name = collectionDocPath(env, 'private_academy_bookings', booking.bookingId);
    await commitWrites(env, accessToken, [{
      update: { name, fields: toFields(status) },
      updateMask: { fieldPaths: Object.keys(status) },
      currentDocument: { exists: true },
    }]);
  }
}

function buildInternalBookingEmail(sender, booking) {
  const dateLabel = formatSpanishDate(booking.date);
  const digits = booking.phone.replace(/\D/g, '');
  const whatsappPhone = digits.length === 9 ? '34' + digits : digits.replace(/^00/, '');
  const transcript = escapeHtml(booking.conversationExcerpt || 'Sin extracto disponible.')
    .replace(/\n/g, '<br>');

  return {
    to: INTERNAL_BOOKING_EMAIL,
    from: `KreateIA <${sender}>`,
    replyTo: booking.email,
    subject: `Nueva llamada agendada · ${booking.name} · ${booking.date} ${booking.time}`,
    html: emailLayout({
      eyebrow: 'Nueva oportunidad comercial',
      title: 'Nueva llamada reservada',
      intro: `La reserva está confirmada para el <strong>${escapeHtml(dateLabel)}</strong> a las <strong>${escapeHtml(booking.time)}</strong>.`,
      body: `
        ${emailDataTable([
          ['Nombre', booking.name],
          ['Empresa o actividad', booking.company],
          ['Teléfono', booking.phone],
          ['Email', booking.email],
          ['Motivo', booking.topic],
          ...(booking.assistantReferral ? [['Referencia de IA', booking.assistantReferral]] : []),
          ['Fecha y hora', `${dateLabel} · ${booking.time} · Europe/Madrid`],
          ['Reserva', booking.bookingId],
        ])}
        <div style="margin-top:18px;padding:16px;border:1px solid #dbe5f0;background:#f7faff;border-radius:8px">
          <div style="margin-bottom:8px;color:#536377;font-size:11px;font-weight:800;text-transform:uppercase">Resumen de la conversación</div>
          <div style="color:#172b45;font-size:13px;line-height:1.65">${transcript}</div>
        </div>
        <div style="margin-top:18px">
          <a href="https://kreateia.com/usuariospriv/#agenda" style="display:inline-block;margin:0 8px 8px 0;padding:11px 15px;color:#fff;background:#063bea;border-radius:7px;text-decoration:none;font-size:13px;font-weight:800">Ver agenda</a>
          <a href="https://wa.me/${whatsappPhone}" style="display:inline-block;margin:0 8px 8px 0;padding:11px 15px;color:#fff;background:#087e53;border-radius:7px;text-decoration:none;font-size:13px;font-weight:800">Abrir WhatsApp</a>
          <a href="mailto:${encodeURIComponent(booking.email)}" style="display:inline-block;padding:11px 15px;color:#fff;background:#1268e8;border-radius:7px;text-decoration:none;font-size:13px;font-weight:800">Responder por email</a>
        </div>
      `,
      footer: 'Aviso interno de KreateIA. El cliente ha aceptado el tratamiento de sus datos para gestionar esta solicitud.',
    }),
  };
}

function buildCustomerBookingEmail(sender, booking) {
  const dateLabel = formatSpanishDate(booking.date) + ' de ' + booking.date.slice(0, 4);
  const day = booking.date.replaceAll('-', '');
  const hour = booking.time.slice(0, 2);
  const calendar = new URL('https://calendar.google.com/calendar/render');
  calendar.search = new URLSearchParams({
    action: 'TEMPLATE',
    text: 'Llamada con KreateIA',
    dates: `${day}T${hour}0000/${day}T${hour}3000`,
    ctz: booking.timezone,
    details: 'El equipo de KreateIA te llamará. Contacto: empresas@kreateia.com',
  });
  const reference = booking.bookingId.replace(/^service_/, '').slice(0, 8).toUpperCase();
  const lastDigits = booking.phone.replace(/\D/g, '').slice(-3);
  return {
    to: booking.email,
    from: `KreateIA <${sender}>`,
    replyTo: INTERNAL_BOOKING_EMAIL,
    subject: `Cita confirmada con KreateIA · ${booking.date} a las ${booking.time}`,
    html: emailLayout({
      eyebrow: 'Llamada gratuita confirmada',
      title: 'Tu cita está reservada.',
      intro: `Hola, <strong>${escapeHtml(booking.name)}</strong>. Nuestro equipo te llamará al número terminado en <strong>${lastDigits}</strong>. No necesitas conectarte a ninguna plataforma.`,
      body: `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eff4ff;border-radius:12px">
          <tr><td style="padding:22px 22px 0;color:#0630bb;font-weight:bold;font-size:17px">${escapeHtml(dateLabel)}</td></tr>
          <tr><td style="padding:5px 22px 0;font-size:44px;font-weight:bold;color:#0b1530">${booking.time} h</td></tr>
          <tr><td style="padding:0 22px 22px;font-size:14px;color:#435677">Hora peninsular española</td></tr>
        </table>
        <p style="font-size:15px;line-height:1.55;color:#233557;margin:22px 0"><strong>Hablaremos de</strong><br>${escapeHtml(booking.topic)}</p>
        <a href="${escapeHtml(calendar.href)}" style="display:block;text-align:center;padding:15px 10px;border-radius:28px;background:#063bea;color:white;font-size:15px;font-weight:bold;text-decoration:none">Añadir a Google Calendar</a>
        <p style="font-size:14px;line-height:1.6;color:#485971;margin:24px 0 0">
          <strong>¿Necesitas cambiar o cancelar la cita?</strong><br>Responde a este correo o
          <a href="https://wa.me/34614403913?text=Consulta%20sobre%20mi%20cita%20${reference}" style="color:#063bea">escríbenos por WhatsApp</a>.
        </p>`,
      footer: `Referencia ${reference} · KreateIA · C/ Lino León Martínez, 6B, Torre Pacheco, Murcia · empresas@kreateia.com`,
    }),
  };
}

function emailLayout({ eyebrow, title, intro, body, footer }) {
  return `
    <!doctype html>
    <html lang="es">
    <head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <style>@media(max-width:480px){.pad{padding:21px!important}.headline{font-size:27px!important}}</style></head>
    <body style="margin:0;background:#eef3f8;font-family:Arial,Helvetica,sans-serif;color:#07111f">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:20px 10px;background:#eef3f8">
        <tr><td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;table-layout:fixed;overflow-wrap:anywhere;overflow:hidden;border:1px solid #dce4ee;border-radius:16px;background:#fff">
            <tr><td class="pad" style="padding:24px 34px">
              <a href="https://kreateia.com/"><img src="https://kreateia.com/assets/brand/kreateia-email.png" alt="KreateIA" width="160" height="40" style="display:block;border:0"></a>
            </td></tr>
            <tr><td class="pad" bgcolor="#081532" style="padding:30px 34px;background:#081532;border-bottom:5px solid #ffae00">
              <div style="font-size:13px;font-weight:bold;text-transform:uppercase;color:#ffbe38">${escapeHtml(eyebrow)}</div>
              <div class="headline" style="margin-top:10px;font-size:34px;line-height:1.12;font-weight:bold;color:#fff">${escapeHtml(title)}</div>
            </td></tr>
            <tr><td class="pad" style="padding:30px 34px">
              <p style="margin:0 0 20px;color:#243a54;font-size:16px;line-height:1.55">${intro}</p>
              ${body}
            </td></tr>
            <tr><td style="padding:17px 28px;background:#f7f9fc;color:#68778b;font-size:11px;line-height:1.5">${escapeHtml(footer)}</td></tr>
          </table>
        </td></tr>
      </table>
    </body>
    </html>
  `;
}

function emailDataTable(rows) {
  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #dce4ee;border-collapse:separate;border-spacing:0;border-radius:8px;overflow:hidden">
      ${rows.map(([label, value]) => `
        <tr>
          <td style="width:34%;padding:11px 13px;border-bottom:1px solid #e7edf4;background:#f7f9fc;color:#637287;font-size:12px">${escapeHtml(label)}</td>
          <td style="padding:11px 13px;border-bottom:1px solid #e7edf4;color:#10243d;font-size:13px;font-weight:700">${escapeHtml(value)}</td>
        </tr>
      `).join('')}
    </table>
  `;
}

function encodeSubject(subject) {
  // Fold UTF-8 encoded words without splitting a multibyte character.
  const words = [];
  let chunk = '';
  for (const char of subject) {
    if (new TextEncoder().encode(chunk + char).length > 42) {
      words.push(chunk);
      chunk = '';
    }
    chunk += char;
  }
  words.push(chunk);
  return words.map(word => `=?UTF-8?B?${base64(word)}?=`).join('\r\n ');
}

async function sendGmail(accessToken, mail) {
  const mime = [
    `To: ${mail.to}`,
    `From: ${mail.from}`,
    `Reply-To: ${mail.replyTo}`,
    `Subject: ${encodeSubject(mail.subject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    base64(mail.html).match(/.{1,76}/g).join('\r\n'),
  ].join('\r\n');

  const response = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw: base64Url(new TextEncoder().encode(mime)) }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error?.message || 'Gmail API no pudo enviar el correo.');
  return data;
}

async function getGmailDelegatedToken(env) {
  const serviceEmail = env.GOOGLE_CLIENT_EMAIL || env.FIREBASE_CLIENT_EMAIL;
  const privateKey = env.GOOGLE_PRIVATE_KEY || env.FIREBASE_PRIVATE_KEY;
  const now = Math.floor(Date.now() / 1000);
  const jwt = await signJwt(
    { alg: 'RS256', typ: 'JWT' },
    {
      iss: serviceEmail,
      sub: env.GMAIL_SENDER,
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
      scope: 'https://www.googleapis.com/auth/gmail.send',
    },
    privateKey
  );
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || 'No se pudo autorizar Gmail.');
  }
  return data.access_token;
}

function buildConversationExcerpt(messages) {
  return (Array.isArray(messages) ? messages : [])
    .slice(-8)
    .map(message => {
      const speaker = message.role === 'assistant' ? 'KIRA' : 'Cliente';
      return `${speaker}: ${cleanText(message.content, 420)}`;
    })
    .filter(Boolean)
    .join('\n')
    .slice(0, 3000);
}

function escapeHtml(value) {
  return String(value || '').replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;',
  }[character]));
}

function validateBookingArgs(args) {
  const date = String(args.date || '').trim();
  const time = String(args.time || '').trim();
  const name = cleanText(args.name, 80);
  const company = cleanText(args.company, 120) || 'Particular';
  const phone = String(args.phone || '').trim();
  const email = String(args.email || '').trim().toLowerCase().slice(0, 160);
  const topic = cleanText(args.topic, 700);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw badRequest('Fecha no válida.');
  if (addDays(date, 0) !== date) throw badRequest('Fecha no válida.');
  if (!ALLOWED_TIMES.includes(time)) throw badRequest('Hora no válida.');
  if (name.length < 2 || /[\r\n]/.test(name)) throw badRequest('Falta el nombre completo.');
  if (company.length < 2) throw badRequest('Falta la empresa o actividad.');
  if (!/^[+\d][\d\s()-]{6,22}$/.test(phone) || !/^\d{7,15}$/.test(phone.replace(/\D/g, ''))) throw badRequest('Teléfono no válido.');
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)) throw badRequest('Email no válido.');
  if (topic.length < 4) throw badRequest('Falta el motivo de la llamada.');

  return { date, time, name, company, phone, email, topic };
}

function sanitizeMessages(rawMessages) {
  if (!Array.isArray(rawMessages)) return [];
  const result = [];
  let totalChars = 0;

  rawMessages.slice(-MAX_MESSAGES).forEach(item => {
    const role = item?.role === 'assistant' ? 'assistant' : 'user';
    const content = cleanText(item?.content, 1200);
    if (!content) return;
    totalChars += content.length;
    if (totalChars <= MAX_TOTAL_CHARS) result.push({ role, content });
  });

  return result;
}


function extractText(content) {
  return (content?.parts || [])
    .filter(part => typeof part.text === 'string')
    .map(part => part.text)
    .join('\n')
    .trim();
}

function lastUserMessage(messages) {
  for (let index = messages.length - 1; index >= 0; index--) {
    if (messages[index].role === 'user') return messages[index].content;
  }
  return '';
}


function activeBlock(doc) {
  if (!doc) return null;
  const data = doc.fields ? fromFields(doc.fields) : doc;
  return String(data?.status || 'blocked').toLowerCase() === 'blocked' ? data : null;
}

function activeSlot(doc) {
  if (!doc) return null;
  const data = doc.fields ? fromFields(doc.fields) : doc;
  const status = String(data?.status || 'booked').toLowerCase();
  return ['cancelled', 'canceled', 'released', 'deleted'].includes(status) ? null : data;
}

function isAnnualGroupSlot(date, time) {
  return date >= ANNUAL_GROUP_START
    && date <= ANNUAL_GROUP_END
    && ANNUAL_GROUP_TIMES.has(time)
    && weekdayForDate(date) === 5
    && !NATIONAL_HOLIDAYS[date];
}

function isPastMadridSlot(date, time) {
  const now = madridNowParts();
  const [hour, minute] = String(time || '').split(':').map(Number);
  const slotMinutes = (hour || 0) * 60 + (minute || 0);
  if (date < now.date) return true;
  if (date > now.date) return false;
  return slotMinutes <= now.minutes;
}

function madridNowParts() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());
  const map = {};
  parts.forEach(part => {
    if (part.type !== 'literal') map[part.type] = part.value;
  });
  return {
    date: `${map.year}-${map.month}-${map.day}`,
    minutes: Number(map.hour || 0) * 60 + Number(map.minute || 0),
  };
}

function madridToday() {
  return madridNowParts().date;
}

function addDays(dateText, amount) {
  const [year, month, day] = dateText.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + amount));
  return date.toISOString().slice(0, 10);
}

function weekdayForDate(dateText) {
  const [year, month, day] = dateText.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

function formatSpanishDate(dateText) {
  const [year, month, day] = dateText.split('-').map(Number);
  return new Intl.DateTimeFormat('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date(Date.UTC(year, month - 1, day, 12)));
}

function slotDocId(date, time) {
  return `${date}_${String(time || '').replace(':', '')}`;
}

async function batchGetDocuments(env, accessToken, collectionName, ids) {
  if (!ids.length) return {};
  const documents = ids.map(id => collectionDocPath(env, collectionName, id));
  const response = await fetch(`${firestoreBase(env)}:batchGet`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ documents }),
  });
  if (!response.ok) throw new Error('No se pudo consultar la agenda.');
  const data = await response.json();
  const result = {};
  (data || []).forEach(item => {
    if (item.found) result[item.found.name.split('/').pop()] = item.found;
  });
  return result;
}

async function commitWrites(env, accessToken, writes, transaction) {
  const response = await fetch(`${firestoreBase(env)}:commit`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ writes, transaction }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`${data?.error?.status || ''} ${data?.error?.message || 'No se pudo guardar la reserva.'}`.trim());
  }
}

function createWrite(documentPath, data) {
  return {
    update: { name: documentPath, fields: toFields(data) },
    currentDocument: { exists: false },
  };
}

function collectionDocPath(env, collectionName, docId) {
  return `projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/${collectionName}/${docId}`;
}

function firestoreBase(env) {
  return `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`;
}

async function getFirebaseAccessToken(env) {
  const now = Math.floor(Date.now() / 1000);
  const jwt = await signJwt(
    { alg: 'RS256', typ: 'JWT' },
    {
      iss: env.FIREBASE_CLIENT_EMAIL,
      scope: 'https://www.googleapis.com/auth/datastore',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    },
    env.FIREBASE_PRIVATE_KEY
  );
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token) {
    throw new Error(data.error_description || 'No se pudo autenticar con Firebase.');
  }
  return data.access_token;
}

async function signJwt(header, payload, privateKey) {
  const unsigned = `${base64Url(JSON.stringify(header))}.${base64Url(JSON.stringify(payload))}`;
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToArrayBuffer(privateKey),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    new TextEncoder().encode(unsigned)
  );
  return `${unsigned}.${base64Url(signature)}`;
}

function pemToArrayBuffer(pem) {
  const clean = String(pem || '')
    .replace(/\\n/g, '\n')
    .replace('-----BEGIN PRIVATE KEY-----', '')
    .replace('-----END PRIVATE KEY-----', '')
    .replace(/\s/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes.buffer;
}

function base64(input) {
  const bytes = typeof input === 'string'
    ? new TextEncoder().encode(input)
    : new Uint8Array(input);
  let binary = '';
  bytes.forEach(byte => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary);
}

function base64Url(input) {
  return base64(input)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

async function sha256(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map(byte => byte.toString(16).padStart(2, '0'))
    .join('');
}

function toFields(object) {
  const fields = {};
  Object.entries(object || {}).forEach(([key, value]) => {
    if (value !== undefined) fields[key] = toValue(value);
  });
  return fields;
}

function toValue(value) {
  if (value === null) return { nullValue: null };
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (typeof value === 'string') return { stringValue: value };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') {
    return Number.isInteger(value)
      ? { integerValue: String(value) }
      : { doubleValue: value };
  }
  if (Array.isArray(value)) return { arrayValue: { values: value.map(toValue) } };
  if (typeof value === 'object') return { mapValue: { fields: toFields(value) } };
  return { stringValue: String(value) };
}

function fromFields(fields) {
  const result = {};
  Object.entries(fields || {}).forEach(([key, value]) => {
    result[key] = fromValue(value);
  });
  return result;
}

function fromValue(value) {
  if (!value || typeof value !== 'object') return null;
  if ('stringValue' in value) return value.stringValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return Number(value.doubleValue);
  if ('booleanValue' in value) return Boolean(value.booleanValue);
  if ('timestampValue' in value) return value.timestampValue;
  if ('nullValue' in value) return null;
  if ('arrayValue' in value) return (value.arrayValue.values || []).map(fromValue);
  if ('mapValue' in value) return fromFields(value.mapValue.fields || {});
  return null;
}

function cleanText(value, maxLength = 1200) {
  return String(value || '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLength);
}


function requireEnv(env, keys) {
  const missing = keys.filter(key => !env[key]);
  if (missing.length) throw new Error(`Faltan variables: ${missing.join(', ')}`);
}

async function checkEdgeRateLimit(context, identity, namespace, limit, windowSeconds) {
  if (typeof caches === 'undefined' || !caches.default) {
    return { allowed: true, retryAfter: 0 };
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  const bucket = Math.floor(nowSeconds / windowSeconds);
  const bucketEndsAt = (bucket + 1) * windowSeconds;
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`${namespace}:${identity}`)
  );
  const hash = Array.from(new Uint8Array(digest).slice(0, 12))
    .map(value => value.toString(16).padStart(2, '0'))
    .join('');
  const key = new Request(`https://rate-limit.kreateia.internal/${namespace}/${hash}/${bucket}`);
  const cached = await caches.default.match(key);
  const current = cached ? Math.max(0, Number(await cached.text()) || 0) : 0;

  if (current >= limit) {
    return {
      allowed: false,
      retryAfter: Math.max(1, bucketEndsAt - nowSeconds),
    };
  }

  const write = caches.default.put(key, new Response(String(current + 1), {
    headers: {
      'Cache-Control': `public, max-age=${windowSeconds}`,
      'Content-Type': 'text/plain',
    },
  }));

  if (typeof context.waitUntil === 'function') context.waitUntil(write);
  else await write;

  return { allowed: true, retryAfter: 0 };
}

function badRequest(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...CORS,
      ...extraHeaders,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
