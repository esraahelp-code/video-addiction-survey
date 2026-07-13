/* =========================================================
   استبيان علمي — منطق التطبيق
   يبني الأسئلة ديناميكيًا، يتحقق من الإجابات، يحفظ محليًا
   تلقائيًا (Auto Save)، ثم يرسل النتيجة إلى Google Sheets
   عبر Google Apps Script.
   ========================================================= */

(() => {
  "use strict";

  /* ---------------------------------------------------------
     0) إعدادات عامة — غيّر الرابط بعد نشر Code.gs كتطبيق ويب
  --------------------------------------------------------- */
  const CONFIG = {
    // ضع هنا رابط تطبيق الويب (Web App URL) الناتج عن نشر Code.gs
    ENDPOINT_URL: "https://script.google.com/macros/s/AKfycbyU5k14pO8qOeaUd8bvCcR5kH77yCSQOwgh80ojR9nTKFAox6EQ6lfrnfT07NC8nVnTHw/exec",
    STORAGE_KEY: "svq_state_v1",
    SUBMITTED_KEY: "svq_submitted_v1",
  };

  /* ---------------------------------------------------------
     1) تصحيح ارتفاع الشاشة على الموبايل (100vh الحقيقي)
  --------------------------------------------------------- */
  function setRealVh() {
    document.documentElement.style.setProperty("--vh", `${window.innerHeight * 0.01}px`);
  }
  setRealVh();
  window.addEventListener("resize", setRealVh);

  /* ---------------------------------------------------------
     2) بنك الأسئلة
     كل سؤال يحمل:
       id      -> رقم داخلي
       key     -> اسم العمود في Google Sheets
       section -> عنوان القسم (يظهر في شريط التقدم)
       text    -> نص السؤال
       type    -> "single" (اختيار واحد) أو "scale" (مقياس 1-5)
       options -> نصوص الاختيارات (لنوع single)
       scaleLabels -> [تسمية الطرف الأدنى، تسمية الطرف الأعلى]
  --------------------------------------------------------- */
  const QUESTIONS = [
    // ---------- القسم ١: البيانات العامة ----------
    {
      id: 1, key: "Age", section: "البيانات العامة", type: "single",
      text: "ما فئتك العمرية؟",
      options: ["أقل من 18 سنة", "18–20 سنة", "21–23 سنة", "24–26 سنة", "أكبر من 26 سنة"]
    },
    {
      id: 2, key: "Gender", section: "البيانات العامة", type: "single",
      text: "ما هو نوعك؟",
      options: ["ذكر", "أنثى", "أفضل عدم الإجابة"]
    },
    {
      id: 3, key: "Status", section: "البيانات العامة", type: "single",
      text: "ما وضعك الحالي؟",
      options: ["طالب", "موظف", "طالب ويعمل", "أخرى"]
    },
    {
      id: 4, key: "StudyWorkHours", section: "البيانات العامة", type: "single",
      text: "في المتوسط، كم ساعة (تقديريًا) تقضي يوميًا في الدراسة أو العمل؟",
      options: ["أقل من ساعة", "من ساعة إلى أقل من 3 ساعات", "من 3 إلى أقل من 5 ساعات", "من 5 إلى أقل من 8 ساعات", "8 ساعات فأكثر"]
    },

    // ---------- القسم ٢: استخدام الفيديوهات القصيرة ----------
    {
      id: 5, key: "WatchingHours", section: "استخدام الفيديوهات القصيرة", type: "single",
      text: "بشكل تقريبي، كم ساعة يوميًا تقضي في مشاهدة الريلز أو الشورتس أو تيك توك؟",
      options: ["أقل من ساعة", "من ساعة إلى أقل من 3 ساعات", "من 3 إلى أقل من 5 ساعات", "5 ساعات فأكثر"]
    },
    {
      id: 6, key: "OpenAnyTime", section: "استخدام الفيديوهات القصيرة", type: "single",
      text: "هل تفتح تطبيق الريلز أو الشورتس في أي وقت فراغ يتاح لك؟",
      options: ["نعم، في أي وقت فراغ", "أفتحه في أوقات محددة فقط"]
    },
    {
      id: 7, key: "InfiniteScrolling", section: "استخدام الفيديوهات القصيرة", type: "single",
      text: "هل تجد نفسك تستمر في التمرير دون أن تشعر بمرور الوقت؟",
      options: ["دائمًا", "أحيانًا", "نادرًا", "أبدًا"]
    },
    {
      id: 8, key: "UseDuringStudy", section: "استخدام الفيديوهات القصيرة", type: "single",
      text: "هل تستخدم الفيديوهات القصيرة أثناء الدراسة أو العمل؟",
      options: ["كثيرًا", "أحيانًا", "نادرًا", "لا"]
    },

    // ---------- القسم ٣: التركيز والإنتاجية ----------
    {
      id: 9, key: "Focus", section: "التركيز والإنتاجية", type: "scale",
      text: "ما مدى قدرتك على التركيز أثناء الدراسة أو العمل؟",
      scaleLabels: ["ضعيف جدًا", "ممتاز"]
    },
    {
      id: 10, key: "PhoneResistance", section: "التركيز والإنتاجية", type: "scale",
      text: "ما مدى صعوبة الدراسة أو العمل لمدة ساعتين متواصلتين دون استخدام الهاتف؟",
      scaleLabels: ["سهل جدًا", "صعب جدًا"]
    },
    {
      id: 11, key: "Reading", section: "التركيز والإنتاجية", type: "scale",
      text: "ما مدى صعوبة قراءة صفحة طويلة من كتاب أو مقال بدون صور؟",
      scaleLabels: ["غير صعب", "صعب جدًا"]
    },
    {
      id: 12, key: "Understanding", section: "التركيز والإنتاجية", type: "single",
      text: "هل تشعر أن قدرتك على استيعاب المعلومات أصبحت أقل من السابق؟",
      options: ["نعم بشكل كبير", "نعم قليلًا", "لا"]
    },
    {
      id: 13, key: "Boredom", section: "التركيز والإنتاجية", type: "single",
      text: "هل تشعر بالملل بسرعة أثناء المحاضرات أو القراءة أو مشاهدة فيلم طويل؟",
      options: ["دائمًا", "أحيانًا", "نادرًا", "أبدًا"]
    },
    {
      id: 14, key: "Memory", section: "التركيز والإنتاجية", type: "single",
      text: "هل تجد صعوبة في تذكر المهام المطلوب منك القيام بها في اليوم التالي؟",
      options: ["نعم", "لا"]
    },
    {
      id: 15, key: "Withdrawal", section: "التركيز والإنتاجية", type: "single",
      text: "إذا قضيت يومًا كاملًا دون مشاهدة الريلز أو الشورتس أو تيك توك، كيف سيكون شعورك؟",
      options: ["أشعر بالقلق أو التوتر", "أشعر بعدم الارتياح قليلًا", "لا أشعر بأي فرق", "غير متأكد"]
    },
  ];

  /* ---------------------------------------------------------
     3) الحالة (State)
  --------------------------------------------------------- */
  let state = {
    currentIndex: 0,      // فهرس السؤال الحالي داخل QUESTIONS
    answers: {},           // { key: value }
    submissionId: null,
  };

  function uuid() {
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === "x" ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(CONFIG.STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        state = { ...state, ...parsed };
      }
    } catch (e) { /* تجاهل أخطاء التخزين المحلي */ }
    if (!state.submissionId) state.submissionId = uuid();
  }

  function saveState() {
    try {
      localStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify(state));
    } catch (e) { /* تجاهل أخطاء التخزين المحلي */ }
  }

  function alreadySubmitted() {
    try { return localStorage.getItem(CONFIG.SUBMITTED_KEY) === "1"; }
    catch (e) { return false; }
  }
  function markSubmitted() {
    try { localStorage.setItem(CONFIG.SUBMITTED_KEY, "1"); } catch (e) {}
  }

  /* ---------------------------------------------------------
     4) عناصر DOM
  --------------------------------------------------------- */
  const el = {
    loader: document.getElementById("loader"),
    progressHeader: document.getElementById("progressHeader"),
    progressFill: document.getElementById("progressFill"),
    progressText: document.getElementById("progressText"),
    sectionText: document.getElementById("sectionText"),
    stage: document.getElementById("stage"),
    screenIntro: document.getElementById("screen-intro"),
    screenQuestion: document.getElementById("screen-question"),
    screenThanks: document.getElementById("screen-thanks"),
    screenError: document.getElementById("screen-error"),
    navFooter: document.getElementById("navFooter"),
    btnBack: document.getElementById("btnBack"),
    btnNext: document.getElementById("btnNext"),
    btnStart: document.getElementById("btnStart"),
    btnRetry: document.getElementById("btnRetry"),
  };

  /* ---------------------------------------------------------
     5) عرض شاشة معيّنة
  --------------------------------------------------------- */
  function showScreen(target) {
    [el.screenIntro, el.screenQuestion, el.screenThanks, el.screenError].forEach((s) => {
      s.classList.remove("active");
    });
    target.classList.add("active");
  }

  /* ---------------------------------------------------------
     6) بناء بطاقة سؤال واحد
  --------------------------------------------------------- */
  function renderQuestion() {
    const q = QUESTIONS[state.currentIndex];
    if (!q) return;

    el.progressHeader.hidden = false;
    el.navFooter.hidden = false;

    // تحديث شريط التقدم
    const pct = Math.round(((state.currentIndex + 1) / QUESTIONS.length) * 100);
    el.progressFill.style.width = pct + "%";
    el.progressText.textContent = toArabicNumerals(`${state.currentIndex + 1} / ${QUESTIONS.length}`);
    el.sectionText.textContent = q.section;

    const currentAnswer = state.answers[q.key];

    let bodyHtml = "";
    if (q.type === "single") {
      bodyHtml = `
        <div class="options" role="radiogroup" aria-label="${escapeHtml(q.text)}">
          ${q.options.map((opt, i) => `
            <button type="button" class="option${currentAnswer === opt ? " selected" : ""}"
                    role="radio" aria-checked="${currentAnswer === opt}"
                    data-value="${escapeHtml(opt)}">
              <span>${escapeHtml(opt)}</span>
              <span class="option-dot" aria-hidden="true"></span>
            </button>
          `).join("")}
        </div>`;
    } else if (q.type === "scale") {
      bodyHtml = `
        <div class="scale-wrap">
          <div class="scale-row" role="radiogroup" aria-label="${escapeHtml(q.text)}">
            ${[1,2,3,4,5].map((n) => `
              <button type="button" class="scale-btn${currentAnswer === n ? " selected" : ""}"
                      role="radio" aria-checked="${currentAnswer === n}" data-value="${n}">
                ${toArabicNumerals(String(n))}
              </button>
            `).join("")}
          </div>
          <div class="scale-labels">
            <span>${escapeHtml(q.scaleLabels[0])}</span>
            <span>${escapeHtml(q.scaleLabels[1])}</span>
          </div>
        </div>`;
    }

    el.screenQuestion.innerHTML = `
      <div class="q-card">
        <p class="q-eyebrow">${escapeHtml(q.section)}</p>
        <h2 class="q-text">${escapeHtml(q.text)}</h2>
        ${bodyHtml}
      </div>`;

    // ربط أحداث الاختيار
    el.screenQuestion.querySelectorAll(".option").forEach((btn) => {
      btn.addEventListener("click", () => selectAnswer(q, btn.dataset.value, btn));
    });
    el.screenQuestion.querySelectorAll(".scale-btn").forEach((btn) => {
      btn.addEventListener("click", () => selectAnswer(q, Number(btn.dataset.value), btn));
    });

    updateNavButtons();
    showScreen(el.screenQuestion);
  }

  function selectAnswer(q, value, btnEl) {
    state.answers[q.key] = value;
    saveState(); // حفظ تلقائي (Auto Save) فور كل إجابة

    // تحديث الحالة البصرية
    const container = btnEl.parentElement;
    container.querySelectorAll(".option, .scale-btn").forEach((b) => b.classList.remove("selected"));
    btnEl.classList.add("selected");

    updateNavButtons();

    // الانتقال التلقائي بعد اختيار قصير (تجربة استخدام أسرع)
    clearTimeout(window.__autoAdvanceTimer);
    window.__autoAdvanceTimer = setTimeout(() => {
      goNext();
    }, 260);
  }

  function updateNavButtons() {
    const q = QUESTIONS[state.currentIndex];
    const answered = state.answers[q.key] !== undefined && state.answers[q.key] !== null && state.answers[q.key] !== "";
    el.btnNext.disabled = !answered;
    el.btnNext.textContent = state.currentIndex === QUESTIONS.length - 1 ? "" : "";
    el.btnNext.innerHTML = state.currentIndex === QUESTIONS.length - 1
      ? `إرسال <span class="btn-arrow">✓</span>`
      : `التالي <span class="btn-arrow">←</span>`;
    el.btnBack.style.visibility = state.currentIndex === 0 ? "hidden" : "visible";
  }

  /* ---------------------------------------------------------
     7) التنقل
  --------------------------------------------------------- */
  function goNext() {
    const q = QUESTIONS[state.currentIndex];
    if (state.answers[q.key] === undefined) return; // تحقق (Validation)

    if (state.currentIndex < QUESTIONS.length - 1) {
      state.currentIndex++;
      saveState();
      renderQuestion();
    } else {
      submitSurvey();
    }
  }

  function goBack() {
    if (state.currentIndex > 0) {
      state.currentIndex--;
      saveState();
      renderQuestion();
    }
  }

  el.btnNext.addEventListener("click", goNext);
  el.btnBack.addEventListener("click", goBack);

  /* ---------------------------------------------------------
     8) بدء الاستبيان
  --------------------------------------------------------- */
  el.btnStart.addEventListener("click", () => {
    if (alreadySubmitted()) {
      // منع إعادة الإرسال من نفس الجهاز/المتصفح
      showScreen(el.screenThanks);
      el.navFooter.hidden = true;
      el.progressHeader.hidden = true;
      return;
    }
    renderQuestion();
  });

  /* ---------------------------------------------------------
     9) الإرسال إلى Google Sheets عبر Apps Script
  --------------------------------------------------------- */
  async function submitSurvey() {
    el.btnNext.disabled = true;
    el.btnNext.innerHTML = `جارٍ الإرسال...`;

    const payload = {
      SubmissionID: state.submissionId,
      ...state.answers,
    };

    try {
      // no-cors + text/plain مطلوب للتوافق مع Google Apps Script Web Apps
      await fetch(CONFIG.ENDPOINT_URL, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload),
      });

      markSubmitted();
      localStorage.removeItem(CONFIG.STORAGE_KEY);
      el.navFooter.hidden = true;
      el.progressHeader.hidden = true;
      showScreen(el.screenThanks);
      restartSuccessAnimation();
    } catch (err) {
      showScreen(el.screenError);
    }
  }

  function restartSuccessAnimation() {
    const svg = document.getElementById("successAnim");
    const clone = svg.cloneNode(true);
    svg.parentNode.replaceChild(clone, svg);
  }

  el.btnRetry.addEventListener("click", () => {
    showScreen(el.screenQuestion);
    submitSurvey();
  });

  /* ---------------------------------------------------------
     10) أدوات مساعدة
  --------------------------------------------------------- */
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function toArabicNumerals(str) {
    const map = { "0":"٠","1":"١","2":"٢","3":"٣","4":"٤","5":"٥","6":"٦","7":"٧","8":"٨","9":"٩" };
    return String(str).replace(/[0-9]/g, (d) => map[d]);
  }

  /* ---------------------------------------------------------
     11) الإقلاع
  --------------------------------------------------------- */
  function boot() {
    loadState();

    // إذا كان هناك تقدم محفوظ سابقًا وسبق أن بدأ المستخدم (وليس مُرسلًا)
    // نتركه في المقدمة، لكن نستأنف تلقائيًا عند الضغط على "ابدأ"
    // بحيث لا يفقد إجاباته إن أغلق المتصفح بالخطأ.

    setTimeout(() => {
      el.loader.classList.add("hidden");
    }, 500);
  }

  boot();
})();
