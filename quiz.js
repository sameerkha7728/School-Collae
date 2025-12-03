
 
    /*
  qu.js — Quiz logic (Only HTML/CSS/JS)
  - Loads questions.json
  - Persists state to localStorage
  - Timer with warnings & auto-submit
  - Palette, pagination, review & printable results
*/

(() => {
  // ----- Config -----
  const QUIZ_DURATION_MIN = 30;      // change timer here
  const PASS_PERCENT = 60;           // change pass threshold here
  const WARN_AT_SECS = [120, 30];    // 2:00 and 0:30 warnings
  const STORAGE_KEY = "admissionQuiz_v1";

  // ----- State -----
  let questions = [];
  let currentIndex = 0;
  let selectedAnswers = {}; // { [id]: optionIndex }
  let flagged = new Set();  // Set of question ids
  let startTime = null;
  let remainingSeconds = QUIZ_DURATION_MIN * 60;
  let timerInterval = null;
  let filteredIndexMap = []; // array of indices after optional filters

  // ----- Elements -----
  const startScreen = document.getElementById("startScreen");
  const quizScreen = document.getElementById("quizScreen");
  const summaryScreen = document.getElementById("summaryScreen");
  const reviewScreen = document.getElementById("reviewScreen");

  const startBtn = document.getElementById("startBtn");
  const resetBtn = document.getElementById("resetBtn");
  const prevBtn = document.getElementById("prevBtn");
  const nextBtn = document.getElementById("nextBtn");
  const submitBtn = document.getElementById("submitBtn");
  const reviewBtn = document.getElementById("reviewBtn");
  const printBtn = document.getElementById("printBtn");
  const retakeBtn = document.getElementById("retakeBtn");
  const backToSummaryBtn = document.getElementById("backToSummaryBtn");

  const timeLeftEl = document.getElementById("timeLeft");
  const progressBar = document.getElementById("progressBar");
  const answeredCountEl = document.getElementById("answeredCount");
  const totalCountEl = document.getElementById("totalCount");

  const paletteGrid = document.getElementById("paletteGrid");

  const qCategory = document.getElementById("qCategory");
  const qDifficulty = document.getElementById("qDifficulty");
  const qNumber = document.getElementById("qNumber");
  const qTotal = document.getElementById("qTotal");
  const qText = document.getElementById("qText");
  const optionsForm = document.getElementById("optionsForm");
  const flagCheck = document.getElementById("flagCheck");

  const loader = document.getElementById("loader");
  const qWrap = document.getElementById("qWrap");
  const toast = document.getElementById("toast");

  const candName = document.getElementById("candName");
  const candClass = document.getElementById("candClass");
  const startCategory = document.getElementById("startCategory");
  const difficultyFilter = document.getElementById("difficultyFilter");

  const summaryMeta = document.getElementById("summaryMeta");
  const summaryStats = document.getElementById("summaryStats");
  const breakdownWrap = document.getElementById("breakdownWrap");
  const reviewList = document.getElementById("reviewList");

  // ----- Utilities -----
  function showToast(msg){
    toast.textContent = msg;
    toast.style.display = "block";
    setTimeout(() => toast.style.display = "none", 3000);
  }

  function fmtTime(total){
    const m = Math.floor(total/60).toString().padStart(2,"0");
    const s = (total%60).toString().padStart(2,"0");
    return `${m}:${s}`;
  }

  function saveState(){
    const payload = {
      selectedAnswers,
      flagged: Array.from(flagged),
      startTime,
      remainingSeconds,
      currentIndex,
      candidate: {
        name: candName.value || "",
        cls: candClass.value || ""
      },
      filters: {
        category: startCategory.value || "",
        difficulty: difficultyFilter.value || ""
      }
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  }

  function loadState(){
    const raw = localStorage.getItem(STORAGE_KEY);
    if(!raw) return null;
    try { return JSON.parse(raw); } catch { return null; }
  }

  function clearState(){
    localStorage.removeItem(STORAGE_KEY);
  }

  function guardIndex(idx){
    if(idx < 0) return 0;
    const last = filteredIndexMap.length ? filteredIndexMap.length - 1 : questions.length - 1;
    if(idx > last) return last;
    return idx;
  }

  function computeAnsweredCount(){
    let count = 0;
    for(const q of getWorkingSet()){
      if(selectedAnswers[q.id] !== undefined) count++;
    }
    return count;
  }

  function updateProgress(){
    const total = getWorkingSet().length;
    const answered = computeAnsweredCount();
    answeredCountEl.textContent = answered;
    totalCountEl.textContent = total;
    const pct = total ? Math.round((answered/total)*100) : 0;
    progressBar.style.width = `${pct}%`;
  }

  function getWorkingSet(){
    if(filteredIndexMap.length){
      return filteredIndexMap.map(i => questions[i]);
    }
    return questions;
  }

  function applyFilters(){
    const cat = startCategory.value.trim();
    const diff = difficultyFilter.value.trim();
    filteredIndexMap = [];
    questions.forEach((q, i) => {
      const okCat = !cat || q.category === cat;
      const okDiff = !diff || q.difficulty === diff;
      if(okCat && okDiff) filteredIndexMap.push(i);
    });
    if(filteredIndexMap.length === 0){
      // no match -> fall back to all
      filteredIndexMap = [];
    }
  }

  function renderPalette(){
    const arr = getWorkingSet();
    paletteGrid.innerHTML = "";
    arr.forEach((q, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "pal-btn";
      btn.textContent = (i+1);
      btn.setAttribute("aria-label", `Go to question ${i+1}`);
      const isCurrent = i === currentIndex;
      const isAnswered = selectedAnswers[q.id] !== undefined;
      const isFlagged = flagged.has(q.id);

      if(isCurrent) btn.classList.add("current");
      if(isAnswered) btn.classList.add("answered");
      if(isFlagged) btn.classList.add("flagged");
      if(!isAnswered && !isFlagged && !isCurrent) btn.classList.add("unvisited");

      btn.addEventListener("click", () => goto(i));
      paletteGrid.appendChild(btn);
    });
  }

  function renderQuestion(){
    const arr = getWorkingSet();
    const total = arr.length;
    const idx = guardIndex(currentIndex);
    currentIndex = idx;

    const q = arr[idx];
    if(!q){ return; }

    qTotal.textContent = total;
    qNumber.textContent = idx + 1;
    qCategory.textContent = q.category;
    qDifficulty.textContent = q.difficulty;
    qText.textContent = q.question;

    // render options
    optionsForm.innerHTML = "";
    q.options.forEach((opt, i) => {
      const id = `opt_${q.id}_${i}`;
      const label = document.createElement("label");
      label.className = "opt";
      label.setAttribute("for", id);

      const input = document.createElement("input");
      input.type = "radio";
      input.name = `q_${q.id}`;
      input.id = id;
      input.value = i;
      input.checked = selectedAnswers[q.id] === i;
      input.addEventListener("change", () => handleSelect(q.id, i));

      const span = document.createElement("span");
      span.textContent = opt;

      label.appendChild(input);
      label.appendChild(span);
      optionsForm.appendChild(label);
    });

    // flag checkbox
    flagCheck.checked = flagged.has(q.id);

    // buttons enable/disable
    prevBtn.disabled = (idx === 0);
    nextBtn.disabled = (idx === total-1);

    renderPalette();
    updateProgress();
    window.scrollTo({top:0, behavior:"smooth"});
    saveState();
  }

  function handleSelect(qid, optIndex){
    selectedAnswers[qid] = optIndex;
    renderPalette();
    updateProgress();
    saveState();
  }

  function toggleFlag(){
    const q = getWorkingSet()[currentIndex];
    if(!q) return;
    if(flagCheck.checked){ flagged.add(q.id); }
    else { flagged.delete(q.id); }
    renderPalette();
    saveState();
  }

  function goto(idx){
    currentIndex = guardIndex(idx);
    renderQuestion();
  }
  function next(){
    goto(currentIndex + 1);
  }
  function prev(){
    goto(currentIndex - 1);
  }

  function startTimer(){
    // if resuming, remainingSeconds already set
    timeLeftEl.textContent = fmtTime(remainingSeconds);
    timerInterval = setInterval(() => {
      remainingSeconds--;
      if(WARN_AT_SECS.includes(remainingSeconds)) {
        showToast(remainingSeconds === 120 ? "⏳ 2 minutes left!" : "⏳ 30 seconds left!");
      }
      if(remainingSeconds <= 0){
        timeLeftEl.textContent = "00:00";
        clearInterval(timerInterval);
        timerInterval = null;
        showToast("⏰ Time up. Submitting…");
        submitQuiz(true);
        return;
      }
      timeLeftEl.textContent = fmtTime(remainingSeconds);
      saveState();
    }, 1000);
  }

  function stopTimer(){
    if(timerInterval){ clearInterval(timerInterval); timerInterval = null; }
  }

  function computeResults(){
    const arr = getWorkingSet();
    let correct = 0;
    const perCat = {}; // {cat:{total, correct}}
    arr.forEach(q => {
      if(!perCat[q.category]) perCat[q.category] = { total:0, correct:0 };
      perCat[q.category].total++;
      if(selectedAnswers[q.id] === q.answerIndex){
        correct++; perCat[q.category].correct++;
      }
    });
    const total = arr.length;
    const percent = total ? Math.round((correct/total)*100) : 0;
    const pass = percent >= PASS_PERCENT;

    return { correct, total, percent, pass, perCat };
  }

  function showSummary(){
    const { correct, total, percent, pass, perCat } = computeResults();
    const name = (candName.value || "Candidate");
    const cls = (candClass.value || "-");
    const timeTaken = (QUIZ_DURATION_MIN*60) - remainingSeconds;
    const takenStr = `${Math.floor(timeTaken/60)}m ${timeTaken%60}s`;

    summaryMeta.innerHTML = `
      <div class="meta">
        <div><strong>Name:</strong> ${escapeHtml(name)}</div>
        <div><strong>Class:</strong> ${escapeHtml(cls)}</div>
      </div>
    `;
    summaryStats.innerHTML = `
      <div class="stats">
        <div class="stat"><strong>Score</strong><div>${correct} / ${total}</div></div>
        <div class="stat"><strong>Percentage</strong><div>${percent}%</div></div>
        <div class="stat"><strong>Status</strong><div>${pass ? "✅ PASS" : "❌ FAIL"} (Pass ≥ ${PASS_PERCENT}%)</div></div>
        <div class="stat"><strong>Time Taken</strong><div>${takenStr}</div></div>
      </div>
    `;

    // Breakdown table
    let rows = Object.keys(perCat).sort().map(cat => {
      const v = perCat[cat];
      const pct = v.total ? Math.round((v.correct/v.total)*100) : 0;
      return `<tr><td>${cat}</td><td>${v.correct}/${v.total}</td><td>${pct}%</td></tr>`;
    }).join("");
    if(!rows) rows = `<tr><td colspan="3">No data</td></tr>`;
    breakdownWrap.innerHTML = `
      <h3>Category Breakdown</h3>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Category</th><th>Correct</th><th>%</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;

    // show screen
    quizScreen.classList.add("hidden");
    reviewScreen.classList.add("hidden");
    summaryScreen.classList.remove("hidden");
  }

  function showReview(){
    const arr = getWorkingSet();
    reviewList.innerHTML = "";
    arr.forEach((q, i) => {
      const chosen = selectedAnswers[q.id];
      const item = document.createElement("div");
      item.className = "review-item";
      const isCorrect = chosen === q.answerIndex;
      const chosenText = chosen !== undefined ? q.options[chosen] : "Not answered";
      const correctText = q.options[q.answerIndex];

      item.innerHTML = `
        <div class="rhead">
          <div class="badge">${q.category}</div>
          <div class="badge tone">${q.difficulty}</div>
          <span style="margin-left:8px; color:#8aa0ff">Q${i+1}</span>
        </div>
        <h3>${escapeHtml(q.question)}</h3>
        <div class="ans">
          <span class="tag ${isCorrect?'correct':'incorrect'}"><strong>${isCorrect?'Correct':'Incorrect'}</strong></span>
          <div><strong>Your answer:</strong> ${escapeHtml(chosenText)}</div>
          <div><strong>Correct answer:</strong> ${escapeHtml(correctText)}</div>
          <div style="margin-top:6px"><em>Explanation:</em> ${escapeHtml(q.explanation || "—")}</div>
        </div>
      `;
      reviewList.appendChild(item);
    });

    summaryScreen.classList.add("hidden");
    reviewScreen.classList.remove("hidden");
  }

  function submitQuiz(auto=false){
    const arr = getWorkingSet();
    const unanswered = arr.filter(q => selectedAnswers[q.id] === undefined);
    if(!auto && unanswered.length){
      const sure = confirm(`You have ${unanswered.length} unanswered question(s). Submit anyway?`);
      if(!sure) return;
    }
    stopTimer();
    showSummary();
  }

  function resetQuiz(){
    const sure = confirm("This will clear your saved progress and restart. Continue?");
    if(!sure) return;
    stopTimer();
    clearState();
    selectedAnswers = {};
    flagged = new Set();
    currentIndex = 0;
    startTime = null;
    remainingSeconds = QUIZ_DURATION_MIN * 60;
    // UI
    summaryScreen.classList.add("hidden");
    reviewScreen.classList.add("hidden");
    startScreen.classList.remove("hidden");
    quizScreen.classList.add("hidden");
    timeLeftEl.textContent = fmtTime(remainingSeconds);
    showToast("Reset complete.");
  }

  function startQuiz(){
    if(!questions.length){
      showToast("Questions not loaded yet. Please wait…");
      return;
    }
    applyFilters();
    // place start at chosen category if provided
    if(filteredIndexMap.length){
      currentIndex = 0;
    } else {
      // if a start category was chosen, jump to first occurrence
      const cat = startCategory.value.trim();
      if(cat){
        const idx = questions.findIndex(q => q.category === cat);
        currentIndex = idx >= 0 ? idx : 0;
      } else currentIndex = 0;
    }

    startScreen.classList.add("hidden");
    summaryScreen.classList.add("hidden");
    reviewScreen.classList.add("hidden");
    quizScreen.classList.remove("hidden");

    // if first time
    if(!startTime){
      startTime = Date.now();
      remainingSeconds = QUIZ_DURATION_MIN * 60;
    }
    renderQuestion();
    startTimer();
  }

  function escapeHtml(str){
    return String(str).replace(/[&<>"']/g, s => ({
      "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
    }[s]));
  }

  async function init(){
    // skeleton on
    loader.classList.remove("hidden");
    qWrap.classList.add("hidden");

    // Load questions.json
    try{
      const res = await fetch("questions.json", {cache:"no-store"});
      questions = await res.json();
    }catch(e){
      showToast("Failed to load questions.json. Ensure the file exists.");
      questions = [];
    }

    // Load previous state if any
    const saved = loadState();
    if(saved){
      selectedAnswers = saved.selectedAnswers || {};
      flagged = new Set(saved.flagged || []);
      startTime = saved.startTime || null;
      remainingSeconds = typeof saved.remainingSeconds === "number" ? saved.remainingSeconds : QUIZ_DURATION_MIN * 60;
      currentIndex = typeof saved.currentIndex === "number" ? saved.currentIndex : 0;

      if(saved.candidate){
        candName.value = saved.candidate.name || "";
        candClass.value = saved.candidate.cls || candClass.value;
      }
      if(saved.filters){
        startCategory.value = saved.filters.category || "";
        difficultyFilter.value = saved.filters.difficulty || "";
      }

      // If there is an active/unfinished attempt, resume to quiz screen
      if(startTime && remainingSeconds > 0){
        startScreen.classList.add("hidden");
        quizScreen.classList.remove("hidden");
        applyFilters();
        renderQuestion();
        startTimer();
        showToast("Session restored.");
      }
    }

    // skeleton off
    loader.classList.add("hidden");
    qWrap.classList.remove("hidden");

    // initial progress
    qTotal.textContent = questions.length || 50;

    // Events
    startBtn.addEventListener("click", startQuiz);
    resetBtn.addEventListener("click", resetQuiz);
    prevBtn.addEventListener("click", prev);
    nextBtn.addEventListener("click", next);
    submitBtn.addEventListener("click", () => submitQuiz(false));
    reviewBtn.addEventListener("click", showReview);
    printBtn.addEventListener("click", () => window.print());
    retakeBtn.addEventListener("click", resetQuiz);
    backToSummaryBtn.addEventListener("click", () => {
      reviewScreen.classList.add("hidden");
      summaryScreen.classList.remove("hidden");
    });

    flagCheck.addEventListener("change", toggleFlag);
    optionsForm.addEventListener("keydown", (e) => {
      // keyboard: arrow up/down to move between radios
      const radios = [...optionsForm.querySelectorAll('input[type="radio"]')];
      const idx = radios.findIndex(r => r === document.activeElement);
      if(e.key === "ArrowDown" || e.key === "ArrowRight"){
        const next = radios[idx+1] || radios[0];
        next.focus();
        e.preventDefault();
      } else if(e.key === "ArrowUp" || e.key === "ArrowLeft"){
        const prev = radios[idx-1] || radios[radios.length-1];
        prev.focus();
        e.preventDefault();
      }
    });

    // before unload save
    window.addEventListener("beforeunload", saveState);
  }

  // init on DOM ready
  document.addEventListener("DOMContentLoaded", init);
})();








    optionsForm.addEventListener("keydown", (e) => {
      // keyboard: arrow up/down or left/right to move between radios
      const radios = [...optionsForm.querySelectorAll('input[type="radio"]')];
      const idx = radios.findIndex(r => r === document.activeElement);

      if(e.key === "ArrowDown" || e.key === "ArrowRight"){
        e.preventDefault();
        const next = (idx + 1) % radios.length;
        radios[next].focus();
      }
      if(e.key === "ArrowUp" || e.key === "ArrowLeft"){
        e.preventDefault();
        const prev = (idx - 1 + radios.length) % radios.length;
        radios[prev].focus();
      }
    });
//    ({// <- init() ends

//   // Boot
//   document.addEventListener("DOMContentLoaded", init);
// })();

