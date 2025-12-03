# School Admission Quiz (Only HTML/CSS/JS)

A fully client-side, production-ready admission quiz with 50 MCQs, timer, palette, review, and printable results.

## Files
- `index.html` — UI structure (start, quiz, summary, review)
- `styles.css` — modern responsive styles + print stylesheet
- `qu.js` — quiz logic (load JSON, timer, palette, review, autosave)
- `questions.json` — 50 questions (5 categories × 10) with explanations

## How to Run
Just put the four files in the **same folder** and open `index.html` in your browser (Chrome/Edge/Firefox). No server required.

> If your browser blocks local `fetch()` for `questions.json`, run a tiny local server:
> - Python 3: `python -m http.server 8000` and open http://localhost:8000

## Edit / Add Questions
Each question object:
```json
{
  "id": 1,
  "question": "…",
  "options": ["A","B","C","D"],
  "answerIndex": 2,
  "category": "Math",
  "difficulty": "Easy",
  "explanation": "Short reason."
}
