import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey:            "AIzaSyBEdhnBzrW-A1HBo95rBzCqiqpr9GEdRoU",
  authDomain:        "tracker-47299.firebaseapp.com",
  projectId:         "tracker-47299",
  storageBucket:     "tracker-47299.firebasestorage.app",
  messagingSenderId: "1060783796346",
  appId:             "1:1060783796346:web:8fcc025e0f47be30ec0bc3",
};

const app  = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db   = getFirestore(app);
