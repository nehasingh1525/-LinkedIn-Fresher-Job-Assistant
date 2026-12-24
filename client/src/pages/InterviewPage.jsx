import React, { useEffect, useState } from 'react';
import { Award, Mic, MicOff, Play, Send } from 'lucide-react';
import { api, apiJson } from '../api/client.js';
import { EmptyState, LoadingSkeleton, PageHeader, ToastStack } from '../components/UI.jsx';

export function InterviewPage() {
  const [history, setHistory] = useState({ interviews: [], sessions: [], reports: [] });
  const [jobs, setJobs] = useState([]);
  const [setup, setSetup] = useState({
    jobId: '',
    role: 'Junior Software Engineer',
    company: '',
    interviewType: 'mixed',
    difficulty: 'fresher',
    durationMinutes: 20,
    mode: 'text'
  });
  const [activeSession, setActiveSession] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [answersMap, setAnswersMap] = useState({});
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answerText, setAnswerText] = useState('');
  const [codeSubmission, setCodeSubmission] = useState('');
  const [report, setReport] = useState(null);
  const [listening, setListening] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const speechSupported = typeof window !== 'undefined' && ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);

  const loadHistory = async () => {
    setLoading(true);
    try {
      const [h, j] = await Promise.all([api('/interviews'), api('/jobs/discover?limit=30')]);
      setHistory(h);
      setJobs(j.items || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadHistory(); }, []);

  const startSession = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setReport(null);
    try {
      const res = await apiJson('/interviews/sessions', 'POST', {
        ...setup,
        jobId: setup.jobId || null,
        durationMinutes: Number(setup.durationMinutes)
      });
      setActiveSession(res.session);
      setQuestions(res.questions || []);
      setAnswersMap({});
      setCurrentIdx(0);
      setAnswerText('');
      setCodeSubmission(res.questions?.[0]?.codingPrompt?.starterCode || '');
      setNotice('Mock interview session started. Categories tailored dynamically to the target role.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const openPastSession = async (sessionId) => {
    setBusy(true);
    try {
      const res = await api(`/interviews/sessions/${sessionId}`);
      setActiveSession(res.session);
      setQuestions(res.questions || []);
      const map = {};
      for (const a of (res.answers || [])) map[a.questionId] = a;
      setAnswersMap(map);
      setReport(res.report || null);
      setCurrentIdx(0);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const submitAnswer = async () => {
    const q = questions[currentIdx];
    if (!q || !activeSession) return;
    setBusy(true);
    setError('');
    try {
      const res = await apiJson(`/interviews/sessions/${activeSession._id}/answer`, 'POST', {
        questionId: q._id,
        answerText,
        codeSubmission
      });
      setAnswersMap((prev) => ({ ...prev, [q._id]: res.answer }));
      if (res.followUpQuestion) {
        setQuestions((prev) => {
          const next = [...prev];
          next.splice(currentIdx + 1, 0, res.followUpQuestion);
          return next;
        });
      }
      setNotice('Answer evaluated.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const completeSession = async () => {
    if (!activeSession) return;
    setBusy(true);
    try {
      const res = await apiJson(`/interviews/sessions/${activeSession._id}/complete`, 'POST', {});
      setActiveSession(res.session);
      setReport(res.report);
      setNotice('Interview report generated.');
      await loadHistory();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const toggleVoiceInput = () => {
    if (!speechSupported) return;
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    const rec = new SpeechRec();
    rec.lang = 'en-US';
    rec.interimResults = false;
    setListening(true);
    rec.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      setAnswerText((prev) => `${prev ? `${prev} ` : ''}${transcript}`);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  };

  const currentQuestion = questions[currentIdx];
  const currentAnswer = currentQuestion ? answersMap[currentQuestion._id] : null;

  if (loading) return <LoadingSkeleton rows={5} />;

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="AI INTERVIEW INTELLIGENCE"
        title="Mock Interview & Question Studio"
        subtitle="Practice role-specific technical, DSA, coding, project, and HR interviews with structured evaluation and topic reports."
      />

      <ToastStack error={error} notice={notice} onClearError={() => setError('')} onClearNotice={() => setNotice('')} />

      <div className="two-col-grid">
        <form className="panel" onSubmit={startSession}>
          <h3>Start a New Mock Interview</h3>
          <div className="form-grid">
            <label>Target Job (optional)
              <select value={setup.jobId} onChange={(e) => {
                const j = jobs.find((item) => item._id === e.target.value);
                setSetup({ ...setup, jobId: e.target.value, role: j?.title || setup.role, company: j?.company || '' });
              }}>
                <option value="">Custom role</option>
                {jobs.map((j) => <option key={j._id} value={j._id}>{j.title} — {j.company}</option>)}
              </select>
            </label>
            <label>Target Role<input required value={setup.role} onChange={(e) => setSetup({ ...setup, role: e.target.value })} /></label>
            <label>Interview Type
              <select value={setup.interviewType} onChange={(e) => setSetup({ ...setup, interviewType: e.target.value })}>
                <option value="mixed">Mixed (Dynamic from JD/Skills)</option>
                <option value="technical">Technical</option>
                <option value="dsa">DSA & Coding</option>
                <option value="project">Project Deep-Dive</option>
                <option value="system_design">System Design</option>
                <option value="hr">HR</option>
                <option value="behavioral">Behavioral</option>
              </select>
            </label>
            <label>Difficulty
              <select value={setup.difficulty} onChange={(e) => setSetup({ ...setup, difficulty: e.target.value })}>
                <option value="fresher">Fresher</option>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </label>
            <label>Duration (minutes)<input type="number" min={10} max={90} value={setup.durationMinutes} onChange={(e) => setSetup({ ...setup, durationMinutes: e.target.value })} /></label>
            <label>Mode
              <select value={setup.mode} onChange={(e) => setSetup({ ...setup, mode: e.target.value })}>
                <option value="text">Text</option>
                <option value="voice" disabled={!speechSupported}>{speechSupported ? 'Voice + Text (Browser Speech API)' : 'Voice (Unsupported in this browser)'}</option>
              </select>
            </label>
          </div>
          <button type="submit" className="button primary" disabled={busy}><Play size={14} /> Start Mock Interview</button>
        </form>

        <section className="panel">
          <h3>Score History & Reports ({history.reports.length})</h3>
          {history.reports.length === 0 ? (
            <EmptyState title="No completed interviews yet" detail="Complete a mock interview session to track topic-wise performance." />
          ) : (
            <div className="recent-list">
              {history.reports.map((r) => (
                <button key={r._id} type="button" className="recent-job" onClick={() => openPastSession(r.sessionId)}>
                  <div className="recent-info">
                    <strong>{r.recommendedNextInterview || 'Mock Interview Report'}</strong>
                    <span>{new Date(r.createdAt).toLocaleString()}</span>
                  </div>
                  <div className="match-number">{r.overallScore}<small>%</small></div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {activeSession && currentQuestion && (
        <section className="panel">
          <div className="panel-heading">
            <div>
              <span className="chip accent">{currentQuestion.category}</span>
              {currentQuestion.isFollowUp && <span className="chip">Follow-up</span>}
              <h3>Question {currentIdx + 1} of {questions.length}</h3>
            </div>
            <div className="btn-row">
              <button type="button" className="button secondary" disabled={currentIdx === 0} onClick={() => {
                const prevIdx = currentIdx - 1;
                setCurrentIdx(prevIdx);
                const prevQ = questions[prevIdx];
                setAnswerText(answersMap[prevQ._id]?.answerText || '');
                setCodeSubmission(answersMap[prevQ._id]?.codeSubmission || prevQ.codingPrompt?.starterCode || '');
              }}>Previous</button>
              <button type="button" className="button secondary" disabled={currentIdx >= questions.length - 1} onClick={() => {
                const nextIdx = currentIdx + 1;
                setCurrentIdx(nextIdx);
                const nextQ = questions[nextIdx];
                setAnswerText(answersMap[nextQ._id]?.answerText || '');
                setCodeSubmission(answersMap[nextQ._id]?.codeSubmission || nextQ.codingPrompt?.starterCode || '');
              }}>Next</button>
              <button type="button" className="button primary" disabled={busy} onClick={completeSession}><Award size={14} /> Finish & Generate Report</button>
            </div>
          </div>

          <p className="question-prompt">{currentQuestion.questionText}</p>

          {currentQuestion.codingPrompt?.isCoding && (
            <label>
              JavaScript Solution (executed against {currentQuestion.codingPrompt.testCases?.length || 0} automated test case(s))
              <textarea className="code-editor" rows={8} value={codeSubmission} onChange={(e) => setCodeSubmission(e.target.value)} />
            </label>
          )}

          <label>
            Your Answer Explanation
            <textarea rows={5} value={answerText} onChange={(e) => setAnswerText(e.target.value)} placeholder="Explain your approach, concepts, and trade-offs clearly..." />
          </label>

          <div className="form-bottom">
            <div className="btn-row">
              {speechSupported && (
                <button type="button" className="button secondary" onClick={toggleVoiceInput}>
                  {listening ? <MicOff size={14} /> : <Mic size={14} />} {listening ? 'Listening…' : 'Dictate Answer'}
                </button>
              )}
            </div>
            <button type="button" className="button primary" disabled={busy} onClick={submitAnswer}><Send size={14} /> Submit & Evaluate</button>
          </div>

          {currentAnswer && (
            <div className="evaluation-box">
              <div className="eval-head">
                <strong>Score: {currentAnswer.evaluation?.overallScore}/100</strong>
                {currentAnswer.testResults?.ran && (
                  <span className="chip accent">Coding Tests: {currentAnswer.testResults.passed}/{currentAnswer.testResults.total} passed</span>
                )}
              </div>
              <p>{currentAnswer.evaluation?.feedback}</p>
              <div className="eval-criteria">
                <span>Technical: {currentAnswer.evaluation?.technicalCorrectness}</span>
                <span>Conceptual: {currentAnswer.evaluation?.conceptualUnderstanding}</span>
                <span>Communication: {currentAnswer.evaluation?.communication}</span>
                <span>Structure: {currentAnswer.evaluation?.answerStructure}</span>
                <span>Problem Solving: {currentAnswer.evaluation?.problemSolving}</span>
              </div>
              {currentAnswer.evaluation?.modelAnswerHint && <p className="muted"><strong>Key points:</strong> {currentAnswer.evaluation.modelAnswerHint}</p>}
            </div>
          )}
        </section>
      )}

      {report && (
        <section className="panel report-panel">
          <h3>Interview Performance Report — {report.overallScore}/100</h3>
          <div className="two-col-grid">
            <div>
              <strong>Topic-wise Performance</strong>
              <ul>
                {(report.topicWisePerformance || []).map((t) => (
                  <li key={t.category}>{t.category}: <strong>{t.averageScore}/100</strong> ({t.questionCount} question(s))</li>
                ))}
              </ul>
              <strong>Recommended Next Interview</strong>
              <p>{report.recommendedNextInterview}</p>
            </div>
            <div>
              <strong>Strengths</strong>
              <ul>{(report.strengths || []).map((s, i) => <li key={i}>{s}</li>)}</ul>
              <strong>Weak Areas & Suggested Practice</strong>
              <ul>{(report.weakAreas || []).map((w, i) => <li key={i}>{w}</li>)}</ul>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
