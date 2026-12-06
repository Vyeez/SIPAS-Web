import { hasVerifiedNim, isInternalNimEmail, NIM_EMAIL_SUFFIX, resolveAccess } from './auth-policy.js';

const SDK = 'https://www.gstatic.com/firebasejs/13.4.0/';
const requiredKeys = ['apiKey','authDomain','projectId','appId'];

export function hasFirebaseConfig(config) {
  return Boolean(config && requiredKeys.every(key => typeof config[key] === 'string' && config[key].trim()));
}

export async function resolveFirebaseConfig() {
  try {
    const {firebaseConfig} = await import('./firebase-config.js');
    if (hasFirebaseConfig(firebaseConfig)) return firebaseConfig;
  } catch (error) {
    console.warn('SIPAS gagal membaca firebase-config.js.',error);
  }
  if (!['https:','http:'].includes(location.protocol)) return null;
  try {
    const response = await fetch('/__/firebase/init.json',{signal:AbortSignal.timeout(5000)});
    if (!response.ok) return null;
    const config = await response.json();
    return config && hasFirebaseConfig(config) ? config : null;
  } catch {
    return null;
  }
}

export async function connectAuth(onSession,onError,config,importModule = url => import(url)) {
  if (!hasFirebaseConfig(config)) throw new Error('Isi konfigurasi proyek di public/assets/firebase-config.js untuk mengaktifkan login.');
  const [{ initializeApp }, sdk] = await Promise.all([
    importModule(SDK+'firebase-app.js'),
    importModule(SDK+'firebase-auth.js'),
  ]);
  const app = initializeApp(config);
  const auth = sdk.getAuth(app);
  if (config.useEmulator && location.hostname === 'localhost') {
    sdk.connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});
  }
  auth.languageCode = 'id';
  const provider = new sdk.GoogleAuthProvider();
  provider.setCustomParameters({ prompt:'select_account' });
  const sameAuthHost = location.protocol === 'https:' && location.hostname === config.authDomain;

  let generation = 0;
  let verifiedNimUid;
  async function publish(user) {
    const current = ++generation;
    let token;
    try { token = user ? await user.getIdTokenResult() : null; }
    catch (error) {
      if (current === generation) throw error;
      return;
    }
    if (current !== generation || (user && auth.currentUser?.uid !== user.uid)) return;
    const providers = user?.providerData?.map(item=>item.providerId) || [];
    const access = resolveAccess(user,token?.claims);
    const nimVerified = access.state==='ready' && hasVerifiedNim(token?.claims);
    verifiedNimUid = nimVerified ? user.uid : undefined;
    const internalEmail = isInternalNimEmail(user?.email);
    const googleLinked = providers.includes('google.com');
    const canLinkGoogle = Boolean((nimVerified || user?.emailVerified && !internalEmail)
      && providers.includes('password') && !googleLinked);
    onSession({...access,uid:user?.uid,email:internalEmail?'':user?.email,nimVerified,googleLinked,canLinkGoogle,
      canLinkEmail:nimVerified && internalEmail && providers.includes('password')});
  }

  const sessionError = error => onError(error,true);
  sdk.onIdTokenChanged(auth,user => { void publish(user).catch(sessionError); },sessionError);
  void sdk.getRedirectResult(auth).then(result => {
    if (result?.user && auth.currentUser?.uid===result.user.uid) return publish(result.user);
  }).catch(error => onError(error,false));
  let nimCall;
  return {
    app,
    useEmulator: config.useEmulator === true,
    signIn(email,password) { return sdk.signInWithEmailAndPassword(auth,email,password); },
    async signInNim(nim,password) {
      if (!nimCall) {
        const functions = await importModule(SDK+'firebase-functions.js');
        const instance = functions.getFunctions(app,'asia-southeast1');
        if (config.useEmulator && location.hostname==='localhost') functions.connectFunctionsEmulator(instance,'127.0.0.1',5001);
        nimCall = functions.httpsCallable(instance,'signInWithNim');
      }
      const { data } = await nimCall({nim,password});
      return sdk.signInWithCustomToken(auth,data.token);
    },
    async register(email,password) {
      if (isInternalNimEmail(email)) throw new Error('Gunakan alamat email aktif milikmu.');
      const { user } = await sdk.createUserWithEmailAndPassword(auth,email,password);
      try { await sdk.sendEmailVerification(user); }
      catch { throw new Error('Akun sudah dibuat. Gunakan tombol Kirim ulang email untuk memverifikasi alamatmu.'); }
    },
    async registerNim(password,saveRequest) {
      const email = crypto.randomUUID()+NIM_EMAIL_SUFFIX;
      const { user } = await sdk.createUserWithEmailAndPassword(auth,email,password);
      try { await saveRequest(user.uid); }
      catch { throw new Error('Akun sudah dibuat. Gunakan “Simpan atau perbaiki NIM pendaftaran” untuk mengirim ulang NIM.'); }
    },
    async google() {
      if (sameAuthHost && window.matchMedia('(pointer: coarse)').matches) {
        return sdk.signInWithRedirect(auth,provider);
      }
      try { return await sdk.signInWithPopup(auth,provider); }
      catch (error) {
        if (error.code !== 'auth/popup-blocked' || !sameAuthHost) throw error;
        return sdk.signInWithRedirect(auth,provider);
      }
    },
    async linkGoogle() {
      const user = auth.currentUser;
      if (!user) throw new Error('Masuk kembali ke akun SIPAS.');
      if ((!user.emailVerified || isInternalNimEmail(user.email)) && verifiedNimUid!==user.uid) {
        throw new Error('Selesaikan verifikasi pendaftaran terlebih dahulu.');
      }
      if (sameAuthHost && window.matchMedia('(pointer: coarse)').matches) return sdk.linkWithRedirect(user,provider);
      try { await sdk.linkWithPopup(user,provider); }
      catch (error) {
        if (error.code !== 'auth/popup-blocked' || !sameAuthHost) throw error;
        return sdk.linkWithRedirect(user,provider);
      }
      await publish(auth.currentUser);
      return true;
    },
    async linkEmail(email,password) {
      const user = auth.currentUser;
      if (!user || !isInternalNimEmail(user.email) || isInternalNimEmail(email)) throw new Error('Gunakan alamat email aktif milikmu.');
      const {claims} = await user.getIdTokenResult();
      if (!hasVerifiedNim(claims) || claims.sipasApproved!==true) throw new Error('Selesaikan verifikasi pendaftaran terlebih dahulu.');
      await sdk.reauthenticateWithCredential(user,sdk.EmailAuthProvider.credential(user.email,password));
      await sdk.verifyBeforeUpdateEmail(user,email,{url:location.origin+location.pathname+'#/tautkan-akun'});
    },
    async resend() {
      if (!auth.currentUser || isInternalNimEmail(auth.currentUser.email)) throw new Error('Belum ada email untuk dikirimi verifikasi.');
      await sdk.sendEmailVerification(auth.currentUser);
    },
    async refresh() {
      const user = auth.currentUser;
      if (user) {
        await sdk.reload(user);
        await user.getIdToken(true);
      }
      await publish(auth.currentUser);
    },
    async reset(email) {
      try { await sdk.sendPasswordResetEmail(auth,email); }
      catch (error) { if (error.code !== 'auth/user-not-found') throw error; }
    },
    signOut() { return sdk.signOut(auth); },
  };
}
