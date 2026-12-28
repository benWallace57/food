import { initializeApp } from 'firebase/app'
import { GoogleAuthProvider, getAuth } from 'firebase/auth'
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore'

// These values identify the project; they are not secrets.
// Access is controlled by sign-in plus the rules in firestore.rules.
const firebaseConfig = {
  apiKey: 'AIzaSyDqJKyl9s9h7651SxX4wvJPnrOdDlvhfkg',
  authDomain: 'meals-1a399.firebaseapp.com',
  projectId: 'meals-1a399',
  storageBucket: 'meals-1a399.firebasestorage.app',
  messagingSenderId: '734736166146',
  appId: '1:734736166146:web:2e10c96291dd4744cc661b',
}

const app = initializeApp(firebaseConfig)

export const auth = getAuth(app)
export const googleProvider = new GoogleAuthProvider()

// Offline cache: the app keeps working in the shop with no signal and syncs later.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
})
