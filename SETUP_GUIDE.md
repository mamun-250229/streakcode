# 🔥 StreakCode — Setup & Deployment Guide
**From zero to live website in ~45 minutes, completely free**

---

## What You'll Have After This Guide
- A live website at `https://streakcode.vercel.app` (or your chosen name)
- Firebase database storing all user data securely
- Firebase Auth handling login/register
- Admin panel to monitor all users
- Completely free — no credit card needed

---

## Tools You Need (All Free)
| Tool | What it does | Sign up at |
|------|-------------|------------|
| **Firebase** | Database + Auth | firebase.google.com |
| **GitHub** | Store your code | github.com |
| **Vercel** | Host your website | vercel.com |
| **Node.js** | Run the project locally | nodejs.org |

---

## STEP 1 — Set Up Node.js on Your Computer

1. Go to **nodejs.org** and download the **LTS** version
2. Install it (just click Next → Next → Finish)
3. Open your terminal / command prompt and verify:
   ```
   node --version
   npm --version
   ```
   Both should print a version number. ✅

---

## STEP 2 — Create Your Firebase Project

### 2a. Create the project
1. Go to **console.firebase.google.com**
2. Click **"Add project"**
3. Name it `streakcode` (or anything you like)
4. **Disable** Google Analytics (not needed)
5. Click **"Create project"** → wait ~30 seconds

### 2b. Enable Authentication
1. In the left sidebar → click **"Authentication"**
2. Click **"Get started"**
3. Click **"Email/Password"** provider
4. Toggle **Enable** ON (first toggle only)
5. Click **Save** ✅

### 2c. Create the Database (Firestore)
1. In the left sidebar → click **"Firestore Database"**
2. Click **"Create database"**
3. Choose **"Start in test mode"** (we'll secure it later)
4. Choose the server location closest to you (e.g. `asia-south1` for Bangladesh)
5. Click **Enable** ✅

### 2d. Get Your Config Keys
1. Click the **gear icon ⚙** (top left, next to "Project Overview")
2. Click **"Project settings"**
3. Scroll down to **"Your apps"**
4. Click **"</> Web"** icon to add a web app
5. Enter any nickname like `streakcode-web`
6. Click **"Register app"**
7. You'll see a block of code like this — **COPY IT**:
   ```js
   const firebaseConfig = {
     apiKey: "AIzaSy...",
     authDomain: "streakcode-xxxxx.firebaseapp.com",
     projectId: "streakcode-xxxxx",
     storageBucket: "streakcode-xxxxx.appspot.com",
     messagingSenderId: "123456789",
     appId: "1:123456789:web:abcdef"
   };
   ```

---

## STEP 3 — Set Up the Project on Your Computer

### 3a. Download and extract
1. Download the **streakcode** project folder (from this zip)
2. Extract it somewhere easy to find, like `C:\Projects\streakcode` or `~/Projects/streakcode`

### 3b. Paste your Firebase config
1. Open the file `src/firebase.js` in any text editor (Notepad, VS Code, etc.)
2. Replace the placeholder values with your actual Firebase config:
   ```js
   const firebaseConfig = {
     apiKey:            "YOUR_ACTUAL_apiKey",
     authDomain:        "YOUR_ACTUAL_authDomain",
     projectId:         "YOUR_ACTUAL_projectId",
     storageBucket:     "YOUR_ACTUAL_storageBucket",
     messagingSenderId: "YOUR_ACTUAL_messagingSenderId",
     appId:             "YOUR_ACTUAL_appId",
   };
   ```
3. Save the file ✅

### 3c. Install dependencies
1. Open terminal inside the project folder:
   - On Windows: `Shift + Right click` inside the folder → "Open PowerShell here"
   - On Mac/Linux: open terminal and `cd path/to/streakcode`
2. Run:
   ```
   npm install
   ```
   This downloads all required packages (~1-2 minutes) ✅

### 3d. Test locally
1. Run:
   ```
   npm run dev
   ```
2. Open your browser at **http://localhost:5173**
3. You should see the StreakCode login screen! 🎉

---

## STEP 4 — Create Your Admin Account

1. While the app is running locally, go to http://localhost:5173
2. Click **"REGISTER"** tab
3. Register with username: `admin` (or whatever username you want for admin)
4. Use a strong password

Now we need to give this account admin privileges in Firebase:

5. Go to **Firebase Console → Firestore Database**
6. Click **"users"** collection
7. Find the document for your admin user (it'll be a long UID)
8. Click the document, then click **"Edit document"**
9. Find the `isAdmin` field and change its value to `true`
10. Click **Save** ✅

Now when you log in with that account, you'll see the Admin Panel!

---

## STEP 5 — Push to GitHub

1. Create a free account at **github.com** if you don't have one
2. Click **"New repository"** → name it `streakcode` → **Public** → Create
3. In your terminal (inside the project folder):
   ```
   git init
   git add .
   git commit -m "Initial commit"
   git branch -M main
   git remote add origin https://github.com/YOUR_USERNAME/streakcode.git
   git push -u origin main
   ```
   Replace `YOUR_USERNAME` with your actual GitHub username ✅

---

## STEP 6 — Deploy to Vercel (Make It Live!)

1. Go to **vercel.com** and sign up with your GitHub account
2. Click **"New Project"**
3. Find your `streakcode` repository and click **"Import"**
4. Vercel auto-detects it's a Vite project — don't change anything
5. Click **"Deploy"** ✅

**Wait ~1 minute** and your site is live at:
```
https://streakcode-YOUR_USERNAME.vercel.app
```

You can share this link with everyone! 🎉

---

## STEP 7 — Secure Your Firebase Database (Important!)

Right now the database is in "test mode" which means anyone could read/write raw data. Let's lock it down.

1. Go to **Firebase Console → Firestore Database → Rules** tab
2. Replace the rules with this:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    // Users can only read/write their own data
    match /users/{userId} {
      allow read: if request.auth != null && request.auth.uid == userId;
      allow write: if request.auth != null && request.auth.uid == userId;
    }

    // Admins can read all user data
    match /users/{userId} {
      allow read: if request.auth != null &&
        get(/databases/$(database)/documents/users/$(request.auth.uid)).data.isAdmin == true;
    }

    // Username registry — anyone can check if username exists (for registration)
    match /usernames/{username} {
      allow read: if true;
      allow write: if request.auth != null;
    }
  }
}
```

3. Click **"Publish"** ✅

---

## STEP 8 — Custom Domain (Optional, Also Free)

If you want `streakcode.com` instead of `streakcode.vercel.app`:

1. Register a `.com` domain at **Namecheap** (~$10/year) or get a free `.is-a.dev` subdomain
2. In Vercel → your project → **Settings → Domains**
3. Add your domain and follow the DNS instructions

---

## Troubleshooting

**"Firebase: Error (auth/configuration-not-found)"**
→ You forgot to paste your Firebase config in `src/firebase.js`

**"Permission denied" errors**
→ Your Firestore security rules may be blocking requests. Go back to Step 7.

**Build fails on Vercel**
→ Make sure you committed the latest code with `git add . && git commit -m "fix" && git push`

**Admin panel shows no users**
→ Make sure you set `isAdmin: true` in Firestore for your admin user (Step 4)

**Notifications don't work on mobile**
→ Push notifications on mobile need PWA setup. They work on desktop browsers for now.

---

## Future Features You Can Add

| Feature | Difficulty | How |
|---------|-----------|-----|
| Email reminders | Medium | Firebase + EmailJS (free) |
| Codeforces auto-verify | Medium | Codeforces public API |
| Streak freeze tokens | Easy | Add field in Firestore |
| Public leaderboard | Easy | Add a `/leaderboard` page |
| Problem logging | Medium | Log problem name/link with each solve |

---

## Cost Summary

| Service | Plan | Cost |
|---------|------|------|
| Firebase | Spark (free) | $0/month |
| Vercel | Hobby (free) | $0/month |
| GitHub | Free | $0/month |
| **TOTAL** | | **$0/month** |

Firebase free tier limits: 50,000 reads/day, 20,000 writes/day, 1GB storage.
For your community size, this is more than enough indefinitely.

---

*Built with React + Vite + Firebase. Good luck with the streak, Jobayer! 🔥*
