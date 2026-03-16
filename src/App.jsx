import { useState, useEffect, useCallback } from "react";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
} from "firebase/auth";
import {
  doc, getDoc, setDoc, updateDoc, collection,
  getDocs, arrayUnion, serverTimestamp,
} from "firebase/firestore";
import { auth, db } from "./firebase";

// ─── Helpers ──────────────────────────────────────────────────
const todayStr = () => new Date().toISOString().slice(0, 10);
const daysAgo  = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
const fmtDate  = (d) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const monthOf  = (d) => new Date(d).toLocaleDateString("en-US", { month: "short" });

const calcStreak = (dates = []) => {
  const set = new Set(dates);
  const t = todayStr(), y = daysAgo(1);
  if (!set.has(t) && !set.has(y)) return 0;
  let streak = 0, d = set.has(t) ? 0 : 1;
  while (set.has(daysAgo(d))) { streak++; d++; }
  return streak;
};

const calcLongest = (dates = []) => {
  if (!dates.length) return 0;
  const sorted = [...new Set(dates)].sort();
  let max = 1, cur = 1;
  for (let i = 1; i < sorted.length; i++) {
    const diff = (new Date(sorted[i]) - new Date(sorted[i - 1])) / 86400000;
    cur = diff === 1 ? cur + 1 : 1;
    if (cur > max) max = cur;
  }
  return max;
};

const timeLeft = () => {
  const now = new Date(), mid = new Date();
  mid.setHours(24, 0, 0, 0);
  return Math.max(0, Math.floor((mid - now) / 1000));
};

const fmtTime = (s) =>
  `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

const getLevelInfo = (total) => {
  if (total < 5)   return { name: "Newbie",      color: "#6e7681", next: 5   };
  if (total < 15)  return { name: "Pupil",        color: "#3fb950", next: 15  };
  if (total < 30)  return { name: "Apprentice",   color: "#58a6ff", next: 30  };
  if (total < 60)  return { name: "Specialist",   color: "#d29922", next: 60  };
  if (total < 100) return { name: "Expert",       color: "#a371f7", next: 100 };
  return               { name: "Master",          color: "#ff5500", next: total };
};

const ADMIN_USERNAME = "admin"; // change this to your preferred admin username

// ─── CSS ──────────────────────────────────────────────────────
const CSS = `
  @import url('https://fonts.googleapis.com/css2?family=Orbitron:wght@400;600;700;900&family=JetBrains+Mono:wght@300;400;500;600&display=swap');
  *{box-sizing:border-box;margin:0;padding:0}
  :root{
    --bg:#060613;--surface:#0c0c22;--card:#111128;--border:#1e1e45;
    --primary:#ff5500;--glow:#ff550066;--amber:#ffaa00;--cyan:#00e5ff;
    --green:#00e676;--text:#d8d8f0;--muted:#5a5a8a;--danger:#ff4444;
    --fh:'Orbitron',monospace;--fb:'JetBrains Mono',monospace;
  }
  body,#root{background:var(--bg);min-height:100vh}
  .app{font-family:var(--fb);background:var(--bg);min-height:100vh;color:var(--text)}

  /* ── Auth ── */
  .auth-bg{min-height:100vh;display:flex;align-items:center;justify-content:center;
    background:radial-gradient(ellipse at 50% 0%,#1a0a00 0%,#060613 60%);padding:24px}
  .auth-card{width:100%;max-width:420px;background:var(--card);border:1px solid var(--border);
    border-radius:16px;padding:40px 36px;box-shadow:0 0 60px #ff550022,0 24px 48px #00000080}
  .auth-logo{font-family:var(--fh);font-size:28px;font-weight:900;color:var(--primary);
    letter-spacing:2px;text-align:center;margin-bottom:4px}
  .auth-sub{text-align:center;color:var(--muted);font-size:12px;margin-bottom:28px;letter-spacing:1px}
  .auth-tabs{display:flex;gap:2px;background:var(--surface);border-radius:8px;padding:3px;margin-bottom:24px}
  .auth-tab{flex:1;padding:8px;text-align:center;border-radius:6px;cursor:pointer;font-size:13px;
    font-family:var(--fb);letter-spacing:1px;transition:all .2s;color:var(--muted);background:transparent;border:none}
  .auth-tab.active{background:var(--primary);color:white;font-weight:600}
  .auth-input{width:100%;background:var(--surface);border:1px solid var(--border);border-radius:8px;
    padding:12px 14px;color:var(--text);font-family:var(--fb);font-size:14px;margin-bottom:12px;
    outline:none;transition:border .2s}
  .auth-input:focus{border-color:var(--primary)}
  .auth-btn{width:100%;padding:13px;background:var(--primary);color:white;border:none;border-radius:8px;
    font-family:var(--fh);font-size:13px;font-weight:700;letter-spacing:2px;cursor:pointer;
    transition:all .2s;margin-top:4px}
  .auth-btn:hover:not(:disabled){background:#ff7722;box-shadow:0 0 24px var(--glow)}
  .auth-btn:disabled{opacity:.5;cursor:not-allowed}
  .auth-error{color:var(--danger);font-size:12px;margin-bottom:12px;padding:8px 12px;
    background:#ff44441a;border-radius:6px;border:1px solid #ff444430}

  /* ── Header ── */
  .header{display:flex;align-items:center;justify-content:space-between;padding:16px 24px;
    background:var(--card);border-bottom:1px solid var(--border);position:sticky;top:0;z-index:10}
  .header-brand{font-family:var(--fh);font-size:16px;font-weight:700;color:var(--primary);letter-spacing:2px}
  .header-right{display:flex;align-items:center;gap:16px}
  .header-streak{display:flex;align-items:center;gap:5px;font-family:var(--fh);font-size:14px;
    font-weight:700;color:var(--amber)}
  .logout-btn{background:transparent;border:1px solid var(--border);color:var(--muted);
    padding:6px 14px;border-radius:6px;cursor:pointer;font-family:var(--fb);font-size:12px;
    transition:all .2s}
  .logout-btn:hover{border-color:var(--primary);color:var(--primary)}

  /* ── Main ── */
  .main{flex:1;padding:24px;max-width:840px;margin:0 auto;width:100%}

  /* ── Streak hero ── */
  .streak-hero{background:linear-gradient(135deg,#111128 0%,#1a0a00 100%);border:1px solid var(--border);
    border-radius:20px;padding:32px;text-align:center;margin-bottom:20px;position:relative;overflow:hidden}
  .streak-hero::before{content:'';position:absolute;inset:0;
    background:radial-gradient(ellipse at 50% 100%,#ff550018 0%,transparent 70%);pointer-events:none}
  .streak-num{font-family:var(--fh);font-size:88px;font-weight:900;line-height:1;color:var(--primary);
    text-shadow:0 0 40px #ff5500aa,0 0 80px #ff550044}
  .streak-fire{font-size:48px;filter:drop-shadow(0 0 16px #ff7700);
    animation:flicker 1.5s ease-in-out infinite alternate}
  .streak-label{font-family:var(--fh);font-size:13px;letter-spacing:4px;color:var(--muted);margin-top:4px}
  @keyframes flicker{0%{transform:scale(1) rotate(-2deg)}100%{transform:scale(1.08) rotate(2deg)}}
  .level-row{display:flex;align-items:center;gap:12px;margin-top:16px;padding-top:16px;
    border-top:1px solid var(--border)}
  .level-badge{padding:4px 12px;border-radius:20px;font-size:11px;font-family:var(--fh);
    font-weight:700;letter-spacing:1px}
  .level-bar-bg{flex:1;height:6px;background:var(--surface);border-radius:3px;overflow:hidden}
  .level-bar-fill{height:100%;border-radius:3px;transition:width 1s ease}
  .level-pct{font-size:11px;color:var(--muted);width:36px;text-align:right}

  /* ── Today card ── */
  .today-card{background:var(--card);border:1px solid var(--border);border-radius:16px;padding:24px;
    margin-bottom:20px;display:flex;align-items:center;justify-content:space-between;gap:20px;flex-wrap:wrap}
  .today-card.done{border-color:#00e67640;background:linear-gradient(135deg,var(--card),#00e67608)}
  .today-card.urgent{border-color:#ff444440;animation:pulse-border 2s infinite}
  @keyframes pulse-border{0%,100%{border-color:#ff444440}50%{border-color:#ff4444aa}}
  .today-label{font-family:var(--fh);font-size:11px;letter-spacing:3px;color:var(--muted);margin-bottom:4px}
  .today-status{font-size:22px;font-family:var(--fh);font-weight:700}
  .today-status.done{color:var(--green)}
  .countdown-timer{font-family:var(--fh);font-size:26px;font-weight:700;color:var(--cyan);letter-spacing:3px}
  .countdown-label{font-size:10px;color:var(--muted);letter-spacing:2px;text-align:center}
  .solve-btn{padding:14px 32px;background:var(--primary);color:white;border:none;border-radius:10px;
    font-family:var(--fh);font-size:13px;font-weight:700;letter-spacing:2px;cursor:pointer;
    transition:all .2s;white-space:nowrap}
  .solve-btn:hover:not(:disabled){background:#ff7722;transform:translateY(-1px);box-shadow:0 8px 24px var(--glow)}
  .solve-btn:disabled{background:#1e1e45;color:var(--muted);cursor:not-allowed;transform:none}
  .done-checkmark{font-size:40px;animation:pop .4s cubic-bezier(.175,.885,.32,1.275)}
  @keyframes pop{0%{transform:scale(0)}100%{transform:scale(1)}}

  /* ── Stats ── */
  .stats-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:20px}
  .stat-card{background:var(--card);border:1px solid var(--border);border-radius:12px;padding:18px 16px;text-align:center}
  .stat-num{font-family:var(--fh);font-size:32px;font-weight:700}
  .stat-lbl{font-size:10px;color:var(--muted);letter-spacing:2px;margin-top:4px}

  /* ── Tabs ── */
  .tabs{display:flex;gap:4px;background:var(--card);border:1px solid var(--border);
    border-radius:10px;padding:4px;margin-bottom:20px}
  .tab-btn{flex:1;padding:9px;text-align:center;border-radius:7px;cursor:pointer;font-size:12px;
    font-family:var(--fh);letter-spacing:1px;transition:all .2s;color:var(--muted);
    background:transparent;border:none}
  .tab-btn.active{background:var(--surface);color:var(--text);border:1px solid var(--border)}

  /* ── Calendar ── */
  .cal-wrap{background:var(--card);border:1px solid var(--border);border-radius:16px;padding:24px}
  .cal-title{font-family:var(--fh);font-size:12px;letter-spacing:3px;color:var(--muted);margin-bottom:16px}
  .cal-cell{width:13px;height:13px;border-radius:3px;cursor:default;transition:transform .1s}
  .cal-cell:hover{transform:scale(1.4)}
  .cal-legend{display:flex;align-items:center;gap:6px;margin-top:12px;font-size:10px;color:var(--muted)}
  .cal-legend-cell{width:11px;height:11px;border-radius:2px}

  /* ── Goals ── */
  .goals-header{display:flex;align-items:center;justify-content:space-between;margin-bottom:16px}
  .goals-title{font-family:var(--fh);font-size:13px;letter-spacing:2px;color:var(--text)}
  .add-goal-btn{padding:8px 18px;background:transparent;border:1px solid var(--primary);
    color:var(--primary);border-radius:8px;font-family:var(--fh);font-size:11px;letter-spacing:1px;
    cursor:pointer;transition:all .2s}
  .add-goal-btn:hover{background:var(--primary);color:white}
  .goal-form{background:var(--card);border:1px solid var(--border);border-radius:12px;
    padding:20px;margin-bottom:16px}
  .goal-input{width:100%;background:var(--surface);border:1px solid var(--border);border-radius:7px;
    padding:10px 12px;color:var(--text);font-family:var(--fb);font-size:13px;margin-bottom:10px;
    outline:none;transition:border .2s}
  .goal-input:focus{border-color:var(--primary)}
  .goal-form-row{display:flex;gap:10px}
  .goal-card{background:var(--card);border:1px solid var(--border);border-radius:12px;
    padding:18px;margin-bottom:12px}
  .goal-card-header{display:flex;align-items:flex-start;justify-content:space-between;margin-bottom:10px}
  .goal-tag{display:inline-block;padding:2px 8px;background:#ffffff0a;border:1px solid var(--border);
    border-radius:4px;font-size:10px;color:var(--muted);margin-top:4px}
  .goal-del-btn{background:transparent;border:none;color:var(--muted);cursor:pointer;font-size:16px;
    padding:2px 6px;border-radius:4px;transition:color .2s}
  .goal-del-btn:hover{color:var(--danger)}
  .goal-progress-bar{height:6px;background:var(--surface);border-radius:3px;overflow:hidden;margin-bottom:6px}
  .goal-progress-fill{height:100%;background:linear-gradient(90deg,var(--primary),var(--amber));
    border-radius:3px;transition:width .8s ease}
  .goal-meta{display:flex;justify-content:space-between;font-size:11px;color:var(--muted)}
  .no-goals{text-align:center;color:var(--muted);padding:40px 20px;font-size:13px}

  /* ── Celebrate ── */
  .celebrate-overlay{position:fixed;inset:0;pointer-events:none;z-index:100;
    display:flex;align-items:center;justify-content:center}
  .celebrate-text{font-family:var(--fh);font-size:48px;font-weight:900;color:var(--primary);
    text-shadow:0 0 40px var(--primary);animation:celebrate-anim 2s ease forwards}
  @keyframes celebrate-anim{
    0%{transform:scale(.5) rotate(-5deg);opacity:0}
    20%{transform:scale(1.2) rotate(2deg);opacity:1}
    80%{transform:scale(1) rotate(0);opacity:1}
    100%{transform:scale(1.1);opacity:0}}

  /* ── Notif bar ── */
  .notif-bar{background:#ffaa0010;border:1px solid #ffaa0030;border-radius:10px;
    padding:12px 16px;display:flex;align-items:center;justify-content:space-between;
    gap:12px;margin-bottom:20px;flex-wrap:wrap}
  .notif-btn{padding:6px 14px;background:var(--amber);color:black;border:none;border-radius:6px;
    font-family:var(--fh);font-size:10px;font-weight:700;letter-spacing:1px;cursor:pointer}

  /* ── Admin ── */
  .admin-wrap{min-height:100vh;background:var(--bg);padding:24px;max-width:960px;margin:0 auto}
  .admin-title{font-family:var(--fh);font-size:22px;font-weight:700;color:var(--primary);letter-spacing:3px}
  .admin-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-bottom:24px}
  .admin-stat{background:var(--card);border:1px solid var(--border);border-radius:12px;padding:16px;text-align:center}
  .user-table{background:var(--card);border:1px solid var(--border);border-radius:16px;overflow:hidden}
  .user-row{padding:14px 20px;border-bottom:1px solid var(--border);display:flex;align-items:center;
    gap:16px;cursor:pointer;transition:background .15s;flex-wrap:wrap}
  .user-row:last-child{border-bottom:none}
  .user-row:hover{background:#ffffff04}
  .user-rank{font-family:var(--fh);font-size:14px;color:var(--muted);width:28px}
  .user-name{font-size:14px;font-weight:500;color:var(--text);flex:1;min-width:80px}
  .user-streak{font-family:var(--fh);font-size:14px;font-weight:700;color:var(--amber)}
  .user-badge{padding:3px 9px;border-radius:20px;font-size:10px;font-family:var(--fh);letter-spacing:1px}
  .badge-done{background:#00e67620;color:var(--green);border:1px solid #00e67640}
  .badge-pending{background:#ff550010;color:#ff7744;border:1px solid #ff550030}
  .user-expanded{padding:16px 20px 20px;background:var(--surface);border-bottom:1px solid var(--border)}
  .mini-cal{display:flex;flex-wrap:wrap;gap:2px;max-width:350px}
  .mini-cell{width:10px;height:10px;border-radius:2px}
  .table-header{padding:10px 20px;background:var(--surface);border-bottom:1px solid var(--border);
    display:flex;gap:16px;font-size:10px;color:var(--muted);letter-spacing:2px;font-family:var(--fh)}

  /* ── Loading ── */
  .loading-screen{min-height:100vh;display:flex;align-items:center;justify-content:center;
    background:var(--bg);flex-direction:column;gap:16px}
  .spinner{width:40px;height:40px;border:3px solid var(--border);border-top-color:var(--primary);
    border-radius:50%;animation:spin .8s linear infinite}
  @keyframes spin{to{transform:rotate(360deg)}}

  @media(max-width:600px){
    .streak-num{font-size:64px}
    .today-card{flex-direction:column;text-align:center}
    .main{padding:16px}
    .auth-card{padding:28px 20px}
    .stats-grid{grid-template-columns:repeat(3,1fr)}
  }
`;

// ─── App ──────────────────────────────────────────────────────
export default function App() {
  const [authUser, setAuthUser] = useState(undefined); // undefined = loading
  const [userData, setUserData] = useState(null);
  const [screen,   setScreen]   = useState("auth");
  const [authTab,  setAuthTab]  = useState("login");
  const [form,     setForm]     = useState({ username: "", password: "" });
  const [error,    setError]    = useState("");
  const [loading,  setLoading]  = useState(false);
  const [saving,   setSaving]   = useState(false);
  const [countdown, setCountdown] = useState(timeLeft());
  const [allUsers,  setAllUsers]  = useState([]);
  const [showGoalForm, setShowGoalForm] = useState(false);
  const [goalForm, setGoalForm] = useState({ title: "", target: "30", deadline: "", tag: "" });
  const [notifGranted, setNotifGranted] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  const [activeTab, setActiveTab] = useState("home");
  const [adminLoading, setAdminLoading] = useState(false);
  const [expandedUser, setExpandedUser] = useState(null);

  // Auth state listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        const snap = await getDoc(doc(db, "users", fbUser.uid));
        if (snap.exists()) {
          const data = snap.data();
          setAuthUser(fbUser);
          setUserData(data);
          setScreen(data.isAdmin ? "admin" : "dashboard");
          if (data.isAdmin) loadAdminData();
        } else {
          setAuthUser(null);
          setScreen("auth");
        }
      } else {
        setAuthUser(null);
        setScreen("auth");
      }
    });
    return unsub;
  }, []);

  // Countdown timer
  useEffect(() => {
    const t = setInterval(() => setCountdown(timeLeft()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if ("Notification" in window) setNotifGranted(Notification.permission === "granted");
  }, []);

  // ── Firebase helpers ────────────────────────────────────────
  const loadAdminData = async () => {
    setAdminLoading(true);
    try {
      const snap = await getDocs(collection(db, "users"));
      const users = snap.docs
        .map(d => ({ uid: d.id, ...d.data() }))
        .filter(u => !u.isAdmin)
        .map(u => ({
          username: u.username,
          streak: calcStreak(u.solvedDates || []),
          longest: calcLongest(u.solvedDates || []),
          total: (u.solvedDates || []).length,
          todayDone: (u.solvedDates || []).includes(todayStr()),
          goals: (u.goals || []).length,
          joinedAt: u.joinedAt,
          solvedDates: u.solvedDates || [],
        }))
        .sort((a, b) => b.streak - a.streak);
      setAllUsers(users);
    } catch (e) { console.error(e); }
    setAdminLoading(false);
  };

  // ── Auth handlers ────────────────────────────────────────────
  const handleAuth = async () => {
    const un = form.username.toLowerCase().trim();
    if (!un || !form.password) { setError("Fill in all fields"); return; }
    setLoading(true); setError("");

    // Fake email from username (Firebase Auth requires email format)
    const fakeEmail = `${un}@streakcode.app`;

    try {
      if (authTab === "login") {
        // Check username exists
        const usernameDoc = await getDoc(doc(db, "usernames", un));
        if (!usernameDoc.exists()) { setError("Username not found — register first!"); setLoading(false); return; }

        await signInWithEmailAndPassword(auth, fakeEmail, form.password);
        // onAuthStateChanged handles the rest

      } else {
        // Register
        if (un.length < 3) { setError("Username: at least 3 characters"); setLoading(false); return; }
        if (form.password.length < 6) { setError("Password: at least 6 characters"); setLoading(false); return; }

        const existingUsername = await getDoc(doc(db, "usernames", un));
        if (existingUsername.exists()) { setError("Username already taken!"); setLoading(false); return; }

        const cred = await createUserWithEmailAndPassword(auth, fakeEmail, form.password);
        const uid = cred.user.uid;

        // Store user data
        await setDoc(doc(db, "users", uid), {
          username: un,
          solvedDates: [],
          goals: [],
          isAdmin: false,
          joinedAt: new Date().toISOString(),
          createdAt: serverTimestamp(),
        });

        // Reserve username
        await setDoc(doc(db, "usernames", un), { uid });

        // Request notifications
        if ("Notification" in window && Notification.permission === "default") {
          Notification.requestPermission().then(p => setNotifGranted(p === "granted"));
        }
        // onAuthStateChanged handles the rest
      }
    } catch (e) {
      const msg = e.code === "auth/wrong-password"    ? "Wrong password"
                : e.code === "auth/email-already-in-use" ? "Username already taken!"
                : e.code === "auth/weak-password"    ? "Password too weak (min 6 chars)"
                : e.code === "auth/too-many-requests" ? "Too many attempts — try later"
                : "Something went wrong. Try again.";
      setError(msg);
    }
    setLoading(false);
  };

  const markSolved = async () => {
    if (!authUser || !userData || (userData.solvedDates || []).includes(todayStr())) return;
    setSaving(true);
    try {
      const newDates = [...(userData.solvedDates || []), todayStr()];
      await updateDoc(doc(db, "users", authUser.uid), { solvedDates: arrayUnion(todayStr()) });
      setUserData(d => ({ ...d, solvedDates: newDates }));
      setCelebrate(true);
      setTimeout(() => setCelebrate(false), 2200);
      if (notifGranted && "Notification" in window) {
        new Notification("🔥 Problem Solved!", {
          body: `Streak: ${calcStreak(newDates)} days! Keep grinding!`,
          icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🔥</text></svg>",
        });
      }
    } catch (e) { console.error(e); }
    setSaving(false);
  };

  const addGoal = async () => {
    if (!goalForm.title.trim() || !authUser) return;
    const goal = {
      id: Date.now(),
      title: goalForm.title.trim(),
      target: parseInt(goalForm.target) || 30,
      deadline: goalForm.deadline || null,
      tag: goalForm.tag || "General",
      createdAt: new Date().toISOString(),
    };
    const newGoals = [...(userData.goals || []), goal];
    await updateDoc(doc(db, "users", authUser.uid), { goals: newGoals });
    setUserData(d => ({ ...d, goals: newGoals }));
    setGoalForm({ title: "", target: "30", deadline: "", tag: "" });
    setShowGoalForm(false);
  };

  const deleteGoal = async (id) => {
    const newGoals = (userData.goals || []).filter(g => g.id !== id);
    await updateDoc(doc(db, "users", authUser.uid), { goals: newGoals });
    setUserData(d => ({ ...d, goals: newGoals }));
  };

  const logout = async () => {
    await signOut(auth);
    setUserData(null); setAllUsers([]); setForm({ username: "", password: "" });
    setError(""); setActiveTab("home");
  };

  const requestNotif = async () => {
    if ("Notification" in window) {
      const p = await Notification.requestPermission();
      setNotifGranted(p === "granted");
    }
  };

  // ── Computed ─────────────────────────────────────────────────
  const solvedDates = userData?.solvedDates || [];
  const streak  = calcStreak(solvedDates);
  const longest = calcLongest(solvedDates);
  const total   = solvedDates.length;
  const todayDone = solvedDates.includes(todayStr());
  const lvl = getLevelInfo(total);
  const lvlPct = lvl.name === "Master" ? 100 : Math.round((total / lvl.next) * 100);
  const thisWeek = solvedDates.filter(d => (new Date() - new Date(d)) / 86400000 < 7).length;
  const urgentTime = countdown < 7200;

  const calDays = Array.from({ length: 91 }, (_, i) => daysAgo(90 - i));
  const solvedSet = new Set(solvedDates);
  const WEEKDAYS = ["S","M","T","W","T","F","S"];

  // ── Loading screen ────────────────────────────────────────────
  if (authUser === undefined) return (
    <div className="app">
      <style>{CSS}</style>
      <div className="loading-screen">
        <div className="spinner" />
        <div style={{ fontFamily: "var(--fh)", fontSize: 13, color: "var(--muted)", letterSpacing: 2 }}>LOADING...</div>
      </div>
    </div>
  );

  // ── Auth screen ───────────────────────────────────────────────
  if (screen === "auth") return (
    <div className="app">
      <style>{CSS}</style>
      <div className="auth-bg">
        <div className="auth-card">
          <div className="auth-logo">🔥 STREAKCODE</div>
          <div className="auth-sub">DAILY CP STREAK TRACKER</div>
          <div className="auth-tabs">
            <button className={`auth-tab ${authTab === "login" ? "active" : ""}`}
              onClick={() => { setAuthTab("login"); setError(""); }}>LOGIN</button>
            <button className={`auth-tab ${authTab === "register" ? "active" : ""}`}
              onClick={() => { setAuthTab("register"); setError(""); }}>REGISTER</button>
          </div>
          {error && <div className="auth-error">⚠ {error}</div>}
          <input className="auth-input" placeholder="Username" value={form.username}
            onChange={e => setForm(f => ({ ...f, username: e.target.value }))}
            onKeyDown={e => e.key === "Enter" && handleAuth()} autoFocus />
          <input className="auth-input" placeholder="Password" type="password" value={form.password}
            onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
            onKeyDown={e => e.key === "Enter" && handleAuth()} />
          <button className="auth-btn" onClick={handleAuth} disabled={loading}>
            {loading ? "..." : authTab === "login" ? "LOGIN →" : "JOIN THE GRIND →"}
          </button>
        </div>
      </div>
    </div>
  );

  // ── Admin screen ──────────────────────────────────────────────
  if (screen === "admin") return (
    <div className="app">
      <style>{CSS}</style>
      <div className="admin-wrap">
        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:28, flexWrap:"wrap", gap:12 }}>
          <div>
            <div className="admin-title">⚙ ADMIN PANEL</div>
            <div style={{ fontSize:11, color:"var(--muted)", marginTop:4, letterSpacing:2 }}>
              STREAKCODE · FULL ACCESS · {userData?.username}
            </div>
          </div>
          <div style={{ display:"flex", gap:10 }}>
            <button style={{ padding:"8px 18px", background:"var(--card)", border:"1px solid var(--border)", color:"var(--text)", borderRadius:8, fontFamily:"var(--fb)", fontSize:12, cursor:"pointer" }}
              onClick={loadAdminData}>⟳ REFRESH</button>
            <button className="logout-btn" onClick={logout}>LOGOUT</button>
          </div>
        </div>

        <div className="admin-stats">
          {[
            { label: "TOTAL USERS",   val: allUsers.length,                             col: "var(--primary)" },
            { label: "SOLVED TODAY",  val: allUsers.filter(u => u.todayDone).length,    col: "var(--green)"   },
            { label: "TOP STREAK",    val: (allUsers[0]?.streak || 0) + "🔥",           col: "var(--amber)"   },
            { label: "TOTAL SOLVES",  val: allUsers.reduce((s,u) => s + u.total, 0),    col: "var(--cyan)"    },
          ].map(s => (
            <div key={s.label} className="admin-stat">
              <div style={{ fontFamily:"var(--fh)", fontSize:28, fontWeight:700, color:s.col }}>
                {adminLoading ? "…" : s.val}
              </div>
              <div style={{ fontSize:10, color:"var(--muted)", letterSpacing:2, marginTop:4 }}>{s.label}</div>
            </div>
          ))}
        </div>

        <div className="user-table">
          <div className="table-header">
            <span style={{ width:28 }}>#</span>
            <span style={{ flex:1 }}>USERNAME</span>
            <span style={{ width:90 }}>STREAK</span>
            <span style={{ width:90 }}>TOTAL</span>
            <span style={{ width:90 }}>TODAY</span>
            <span style={{ width:60 }}>GOALS</span>
          </div>
          {adminLoading
            ? <div style={{ padding:40, textAlign:"center", color:"var(--muted)", fontSize:13 }}>Loading users...</div>
            : allUsers.length === 0
            ? <div style={{ padding:40, textAlign:"center", color:"var(--muted)", fontSize:13 }}>No users yet.</div>
            : allUsers.map((u, i) => (
              <div key={u.username}>
                <div className="user-row" onClick={() => setExpandedUser(expandedUser === u.username ? null : u.username)}>
                  <span className="user-rank">{i===0?"🥇":i===1?"🥈":i===2?"🥉":`${i+1}`}</span>
                  <span className="user-name">{u.username} <span style={{ fontSize:10, color:"var(--muted)" }}>· {getLevelInfo(u.total).name}</span></span>
                  <span className="user-streak">{u.streak}🔥</span>
                  <span style={{ width:90, fontSize:13, color:"var(--muted)" }}>{u.total} solved</span>
                  <span style={{ width:90 }}>
                    <span className={`user-badge ${u.todayDone ? "badge-done" : "badge-pending"}`}>
                      {u.todayDone ? "✓ DONE" : "PENDING"}
                    </span>
                  </span>
                  <span style={{ width:60, fontSize:12, color:"var(--muted)" }}>{u.goals}</span>
                </div>
                {expandedUser === u.username && (
                  <div className="user-expanded">
                    <div style={{ fontSize:11, color:"var(--muted)", letterSpacing:2, marginBottom:10 }}>
                      LAST 91 DAYS · {u.total} TOTAL SOLVES · LONGEST {u.longest}🔥
                    </div>
                    <div className="mini-cal">
                      {Array.from({ length:91 }, (_,idx) => daysAgo(90 - idx)).map(d => (
                        <div key={d} className="mini-cell"
                          style={{ background: new Set(u.solvedDates).has(d) ? "var(--primary)" : "var(--surface)" }}
                          title={d} />
                      ))}
                    </div>
                    <div style={{ marginTop:12, fontSize:12, color:"var(--muted)" }}>
                      Joined: <span style={{ color:"var(--text)" }}>{u.joinedAt ? fmtDate(u.joinedAt) : "—"}</span>
                    </div>
                  </div>
                )}
              </div>
            ))
          }
        </div>
      </div>
    </div>
  );

  // ── Dashboard ─────────────────────────────────────────────────
  return (
    <div className="app">
      <style>{CSS}</style>

      {celebrate && (
        <div className="celebrate-overlay">
          <div className="celebrate-text">🔥 STREAK!</div>
        </div>
      )}

      {/* Header */}
      <div className="header">
        <div className="header-brand">🔥 STREAKCODE</div>
        <div className="header-right">
          <div className="header-streak">{streak}🔥</div>
          <div style={{ fontSize:12, color:"var(--muted)" }}>{userData?.username}</div>
          <button className="logout-btn" onClick={logout}>LOGOUT</button>
        </div>
      </div>

      <div className="main">

        {/* Notification banner */}
        {!notifGranted && "Notification" in window && (
          <div className="notif-bar">
            <div style={{ fontSize:12, color:"var(--amber)" }}>
              🔔 Enable notifications to get daily reminders when you forget to solve!
            </div>
            <button className="notif-btn" onClick={requestNotif}>ENABLE</button>
          </div>
        )}

        {/* Streak Hero */}
        <div className="streak-hero">
          <div className="streak-fire">{streak >= 7 ? "🔥" : streak >= 3 ? "⚡" : "💡"}</div>
          <div className="streak-num">{streak}</div>
          <div className="streak-label">DAY STREAK</div>
          <div className="level-row">
            <div className="level-badge"
              style={{ background: lvl.color+"22", color: lvl.color, border:`1px solid ${lvl.color}44` }}>
              {lvl.name.toUpperCase()}
            </div>
            <div className="level-bar-bg">
              <div className="level-bar-fill"
                style={{ width:`${lvlPct}%`, background:`linear-gradient(90deg,${lvl.color},var(--amber))` }} />
            </div>
            <div className="level-pct" style={{ color: lvl.color }}>{lvlPct}%</div>
          </div>
        </div>

        {/* Today's Task */}
        <div className={`today-card ${todayDone ? "done" : urgentTime ? "urgent" : ""}`}>
          <div>
            <div className="today-label">TODAY'S MISSION</div>
            <div className={`today-status ${todayDone ? "done" : ""}`}>
              {todayDone ? "✓ Problem Solved!" : "Solve at least 1 problem"}
            </div>
            <div style={{ fontSize:11, color:"var(--muted)", marginTop:4 }}>{todayStr()}</div>
          </div>
          <div style={{ textAlign:"center" }}>
            <div className="countdown-timer" style={{ color: urgentTime && !todayDone ? "var(--danger)" : "var(--cyan)" }}>
              {fmtTime(countdown)}
            </div>
            <div className="countdown-label">TIME REMAINING TODAY</div>
          </div>
          {todayDone
            ? <div className="done-checkmark">✅</div>
            : <button className="solve-btn" onClick={markSolved} disabled={saving || todayDone}>
                {saving ? "SAVING..." : "✓ MARK SOLVED"}
              </button>
          }
        </div>

        {/* Stats */}
        <div className="stats-grid">
          {[
            { num: longest,  lbl: "LONGEST STREAK", col: "var(--amber)", sfx: "🔥" },
            { num: total,    lbl: "TOTAL SOLVED",    col: "var(--cyan)",  sfx: ""   },
            { num: thisWeek, lbl: "THIS WEEK",        col: "var(--green)", sfx: ""   },
          ].map(s => (
            <div key={s.lbl} className="stat-card">
              <div className="stat-num" style={{ color: s.col }}>{s.num}{s.sfx}</div>
              <div className="stat-lbl">{s.lbl}</div>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div className="tabs">
          {[["home","📊 STATS"],["calendar","📅 CALENDAR"],["goals","🎯 GOALS"]].map(([id, label]) => (
            <button key={id} className={`tab-btn ${activeTab === id ? "active" : ""}`}
              onClick={() => setActiveTab(id)}>{label}</button>
          ))}
        </div>

        {/* ── HOME tab ── */}
        {activeTab === "home" && (
          <div className="cal-wrap">
            <div className="cal-title">RECENT ACTIVITY — LAST 14 DAYS</div>
            <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
              {Array.from({ length:14 }, (_,i) => daysAgo(13-i)).map(d => {
                const done = solvedSet.has(d);
                return (
                  <div key={d} style={{ textAlign:"center" }}>
                    <div style={{ width:36, height:36, borderRadius:8,
                      background: done ? "var(--primary)" : "var(--surface)",
                      border: `1px solid ${done ? "var(--primary)" : "var(--border)"}`,
                      display:"flex", alignItems:"center", justifyContent:"center",
                      fontSize: done ? 18 : 11, color: done ? "white" : "var(--muted)",
                      boxShadow: done ? "0 0 12px var(--glow)" : "none" }}>
                      {done ? "🔥" : new Date(d).getDate()}
                    </div>
                    <div style={{ fontSize:9, color:"var(--muted)", marginTop:3 }}>
                      {new Date(d).toLocaleDateString("en",{ weekday:"short" })}
                    </div>
                  </div>
                );
              })}
            </div>
            <div style={{ marginTop:20, paddingTop:12, borderTop:"1px solid var(--border)", fontSize:12, color:"var(--muted)" }}>
              <span>🔥 Longest streak: <span style={{ color:"var(--amber)", fontFamily:"var(--fh)" }}>{longest} days</span></span>
              <span style={{ marginLeft:20 }}>📅 Joined: <span style={{ color:"var(--text)" }}>{userData?.joinedAt ? fmtDate(userData.joinedAt) : "—"}</span></span>
            </div>
          </div>
        )}

        {/* ── CALENDAR tab ── */}
        {activeTab === "calendar" && (
          <div className="cal-wrap">
            <div className="cal-title">CONTRIBUTION CALENDAR — LAST 91 DAYS</div>
            <div style={{ overflowX:"auto" }}>
              <div style={{ display:"flex", gap:3 }}>
                <div style={{ display:"flex", flexDirection:"column", gap:3, paddingTop:18 }}>
                  {WEEKDAYS.map((d,i) => (
                    <div key={i} style={{ height:13, fontSize:8, color:"var(--muted)", lineHeight:"13px", width:12 }}>
                      {i%2===0 ? d : ""}
                    </div>
                  ))}
                </div>
                <div style={{ display:"flex", gap:3 }}>
                  {Array.from({ length:13 }, (_,w) => {
                    const weekDays = calDays.slice(w*7, w*7+7);
                    const showMonth = w===0 || (w>0 && monthOf(calDays[w*7]) !== monthOf(calDays[w*7-1]));
                    return (
                      <div key={w} style={{ display:"flex", flexDirection:"column", gap:3 }}>
                        <div style={{ fontSize:8, color: showMonth ? "var(--muted)" : "transparent", height:12, marginBottom:4, whiteSpace:"nowrap" }}>
                          {monthOf(calDays[w*7])}
                        </div>
                        {weekDays.map(d => (
                          <div key={d} className="cal-cell" title={`${d}${solvedSet.has(d)?" ✓":""}`}
                            style={{ background: solvedSet.has(d) ? "var(--primary)" : "#1a1a2e",
                              boxShadow: solvedSet.has(d) ? "0 0 6px var(--glow)" : "none" }} />
                        ))}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
            <div className="cal-legend">
              <span>Less</span>
              {["#1a1a2e","#7c3d00","#c45e00","#ff5500"].map((c,i) => (
                <div key={i} className="cal-legend-cell" style={{ background:c }} />
              ))}
              <span>More</span>
            </div>
          </div>
        )}

        {/* ── GOALS tab ── */}
        {activeTab === "goals" && (
          <div>
            <div className="goals-header">
              <div className="goals-title">🎯 MY GOALS</div>
              <button className="add-goal-btn" onClick={() => setShowGoalForm(v => !v)}>+ ADD GOAL</button>
            </div>

            {showGoalForm && (
              <div className="goal-form">
                <input className="goal-input" placeholder="Goal title (e.g. Solve 30 problems this month)"
                  value={goalForm.title} onChange={e => setGoalForm(f => ({ ...f, title:e.target.value }))} />
                <div className="goal-form-row">
                  <input className="goal-input" placeholder="Target number" type="number" min="1"
                    style={{ flex:1 }} value={goalForm.target}
                    onChange={e => setGoalForm(f => ({ ...f, target:e.target.value }))} />
                  <input className="goal-input" type="date" style={{ flex:1 }}
                    value={goalForm.deadline}
                    onChange={e => setGoalForm(f => ({ ...f, deadline:e.target.value }))} />
                </div>
                <input className="goal-input" placeholder="Tag (e.g. DP, Graphs, Rating 1200...)"
                  value={goalForm.tag} onChange={e => setGoalForm(f => ({ ...f, tag:e.target.value }))} />
                <div style={{ display:"flex", gap:8 }}>
                  <button style={{ padding:"9px 20px", background:"var(--primary)", color:"white", border:"none", borderRadius:7, fontFamily:"var(--fh)", fontSize:11, letterSpacing:1, cursor:"pointer" }}
                    onClick={addGoal}>SAVE GOAL</button>
                  <button style={{ padding:"9px 16px", background:"transparent", border:"1px solid var(--border)", color:"var(--muted)", borderRadius:7, fontFamily:"var(--fb)", fontSize:12, cursor:"pointer" }}
                    onClick={() => setShowGoalForm(false)}>CANCEL</button>
                </div>
              </div>
            )}

            {(userData?.goals||[]).length === 0 && !showGoalForm
              ? <div className="no-goals">
                  <div style={{ fontSize:32, marginBottom:8 }}>🎯</div>
                  <div>No goals yet.</div>
                  <div style={{ marginTop:6, fontSize:11 }}>Set a target to track your progress.</div>
                </div>
              : (userData?.goals||[]).map(goal => {
                  const progress = Math.min(100, Math.round((total / goal.target) * 100));
                  const daysLeft = goal.deadline ? Math.max(0, Math.ceil((new Date(goal.deadline) - new Date()) / 86400000)) : null;
                  return (
                    <div key={goal.id} className="goal-card">
                      <div className="goal-card-header">
                        <div>
                          <div style={{ fontSize:14, fontWeight:500, color:"var(--text)" }}>{goal.title}</div>
                          {goal.tag && <span className="goal-tag">{goal.tag}</span>}
                        </div>
                        <button className="goal-del-btn" onClick={() => deleteGoal(goal.id)}>✕</button>
                      </div>
                      <div className="goal-progress-bar">
                        <div className="goal-progress-fill" style={{ width:`${progress}%` }} />
                      </div>
                      <div className="goal-meta">
                        <span>{total} / {goal.target} solves ({progress}%)</span>
                        <span>{daysLeft !== null ? `${daysLeft}d left` : fmtDate(goal.createdAt)}</span>
                      </div>
                    </div>
                  );
                })
            }
          </div>
        )}

      </div>
    </div>
  );
}
