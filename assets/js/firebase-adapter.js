import { reserveWithRetry } from "./sequence-retry.mjs";
/* Entity revisions prevent silent last-writer-wins overwrites. */
import { initializeApp } from "firebase/app";
import {
  getAuth,
  setPersistence,
  browserSessionPersistence,
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
} from "firebase/auth";
import {
  getFirestore,
  collection,
  getDocs,
  getDoc,
  doc,
  query,
  where,
  runTransaction,
  serverTimestamp,
  onSnapshot,
  deleteDoc,
  Bytes,
} from "firebase/firestore";

export async function createFirebaseAdapter(config) {
  const app = initializeApp(config),
    auth = getAuth(app),
    firestore = getFirestore(app);
  await setPersistence(auth, browserSessionPersistence);
  const organization = "lexsan",
    prefix = "organizations/" + organization;
  let user = null,
    baseline = new Map(),
    revisions = new Map();
  function groups() {
    const shared = ["clients", "tickets", "inventory"];
    return user.role === "tecnico" ? shared : [...shared, "expenses"];
  }
  function sourceFor(group) {
    const source = collection(firestore, prefix + "/" + group);
    return group === "tickets" && user.role === "tecnico"
      ? query(source, where("payload.work.assignedUid", "==", user.uid))
      : source;
  }
  const path = (group, id) =>
    prefix + "/" + group + "/" + encodeURIComponent(String(id));
  const key = (group, item) =>
    path(
      group,
      group === "clients"
        ? item.id
        : group === "inventory"
          ? item.code
          : item.id,
    );
  const items = (data) =>
    groups().flatMap((group) =>
      (data[group] || []).map((item) => ({
        group,
        item,
        path: key(group, item),
      })),
    );
  async function encode(item, group) {
    const copy = structuredClone(item);
    if (group === "tickets") {
      copy.eval.photos = [];
      copy.receipts = [];
    }
    return copy;
  }
  async function decode(item, group) {
    return encode(item, group);
  }
  async function load() {
    baseline = new Map();
    revisions = new Map();
    const result = {
      schemaVersion: 3,
      next: 1,
      clients: [],
      tickets: [],
      inventory: [],
      expenses: [],
      users: [],
    };
    for (const group of groups()) {
      const snapshots = await getDocs(sourceFor(group));
      for (const snap of snapshots.docs) {
        const record = snap.data(),
          item = await decode(record.payload, group);
        result[group].push(item);
        baseline.set(snap.ref.path, JSON.stringify(item));
        revisions.set(snap.ref.path, record.revision);
      }
    }
    const members = await getDocs(
      query(
        collection(firestore, "users"),
        where("organization", "==", organization),
      ),
    );
    result.users = members.docs.map((d) => ({ uid: d.id, ...d.data() }));
    if (user.role !== "tecnico") {
      const library = await getDoc(doc(firestore, prefix + "/settings/quoteLibrary"));
      result.quoteLibrary = library.exists() ? library.data() : {};
    }
    return result;
  }
  async function openSession(account) {
    try {
      const profile = await getDoc(doc(firestore, "users", account.uid));
      if (!profile.exists() || !profile.data().active ||
          profile.data().organization !== organization ||
          !["gerencia", "administracion", "tecnico"].includes(profile.data().role)) {
        throw Error("Sin acceso");
      }
      user = { ...profile.data(), uid: account.uid };
      return { user, data: await load() };
    } catch (e) {
      user = null;
      await signOut(auth);
      throw e;
    }
  }
  return {
    // Credencial del usuario para servicios propios (el lector de facturas con IA).
    idToken: () => auth.currentUser ? auth.currentUser.getIdToken() : null,
    async uploadInventoryPhoto(blob) {
      if (!user || !["gerencia", "administracion"].includes(user.role)) throw Error("Sin permiso para subir fotos.");
      const photoPath = prefix + "/inventoryPhotos/" + crypto.randomUUID();
      const image = Bytes.fromUint8Array(new Uint8Array(await blob.arrayBuffer()));
      // Con transacción, sin conexión da error en vez de quedarse esperando.
      try {
        await runTransaction(firestore, async tx => {
          tx.set(doc(firestore, photoPath), { image, createdBy: auth.currentUser.uid, createdAt: serverTimestamp() });
        });
      } catch (error) {
        console.error(error);
        throw Error(error.code === "permission-denied" ? "Firebase no permitió guardar la foto. Avisa a administración." : "No se pudo guardar la foto. Revisa la conexión e inténtalo de nuevo.");
      }
      return photoPath;
    },
    async inventoryPhoto(photoPath) {
      if (!user || !photoPath.startsWith(prefix + "/inventoryPhotos/")) throw Error("Foto no válida.");
      const snapshot = await getDoc(doc(firestore, photoPath));
      if (!snapshot.exists()) throw Error("Foto no disponible.");
      return new Blob([snapshot.data().image.toUint8Array()], { type: "image/jpeg" });
    },
    // Proveedores: un documento por proveedor, con control de revisiones.
    watchSuppliers(receive, onError) {
      return onSnapshot(collection(firestore, prefix + "/suppliers"), snapshot => {
        if (!snapshot.metadata.fromCache) receive(snapshot.docChanges().filter(c => c.type !== "removed").map(c => c.doc.data()));
      }, onError);
    },
    async saveSupplier(payload, revision) {
      const ref = doc(firestore, prefix + "/suppliers/" + payload.id);
      try {
        return await runTransaction(firestore, async tx => {
          const current = await tx.get(ref);
          if ((current.exists() ? current.data().revision : 0) !== revision) throw Error("Otro usuario modificó este proveedor. Vuelve a la lista y ábrelo de nuevo.");
          tx.set(ref, { payload, revision: revision + 1, updatedBy: auth.currentUser.uid, updatedAt: serverTimestamp() });
          return revision + 1;
        });
      } catch (error) {
        if (!error.code) throw error;
        console.error(error);
        throw Error(error.code === "permission-denied" ? "Firebase no permitió guardar el proveedor." : "No se pudo guardar. Revisa la conexión e inténtalo de nuevo.");
      }
    },
    // Seguimiento de servicios. El historial es un solo documento comprimido; lo nuevo y lo editado va en services.
    // Compras: el historial del Excel es un solo documento comprimido que se carga una vez; lo nuevo y lo editado va aparte.
    async purchaseHistory() {
      const snapshot = await getDoc(doc(firestore, prefix + "/purchaseHistory/base"));
      if (!snapshot.exists()) return null;
      const stream = new Blob([snapshot.data().data.toUint8Array()]).stream().pipeThrough(new DecompressionStream("gzip"));
      return new Response(stream).json();
    },
    async savePurchaseHistory(history) {
      const stream = new Blob([JSON.stringify(history)]).stream().pipeThrough(new CompressionStream("gzip"));
      const data = Bytes.fromUint8Array(new Uint8Array(await new Response(stream).arrayBuffer()));
      const ref = doc(firestore, prefix + "/purchaseHistory/base");
      await runTransaction(firestore, async tx => {
        if ((await tx.get(ref)).exists()) throw Error("El historial ya estaba cargado.");
        tx.set(ref, { data, createdBy: auth.currentUser.uid, createdAt: serverTimestamp() });
      });
    },
    watchPurchases(receive, onError) {
      return onSnapshot(collection(firestore, prefix + "/purchases"), snapshot => {
        if (!snapshot.metadata.fromCache) receive(snapshot.docChanges().filter(c => c.type !== "removed").map(c => c.doc.data()));
      }, onError);
    },
    // Todas las líneas de una factura se guardan juntas, o ninguna.
    async savePurchases(list) {
      try {
        await runTransaction(firestore, async tx => {
          const refs = list.map(({ payload }) => doc(firestore, prefix + "/purchases/" + payload.id));
          const current = await Promise.all(refs.map(ref => tx.get(ref)));
          current.forEach((snapshot, i) => { if ((snapshot.exists() ? snapshot.data().revision : 0) !== list[i].revision) throw Error("Otro usuario modificó esta compra. Vuelve a la lista y ábrela de nuevo."); });
          list.forEach(({ payload, revision }, i) => tx.set(refs[i], { payload, revision: revision + 1, updatedBy: auth.currentUser.uid, updatedAt: serverTimestamp() }));
        });
      } catch (error) {
        if (!error.code) throw error;
        console.error(error);
        throw Error(error.code === "permission-denied" ? "Firebase no permitió guardar la compra." : "No se pudo guardar. Revisa la conexión e inténtalo de nuevo.");
      }
    },
    async serviceHistory() {
      const snapshot = await getDoc(doc(firestore, prefix + "/serviceHistory/base"));
      if (!snapshot.exists()) return null;
      const stream = new Blob([snapshot.data().data.toUint8Array()]).stream().pipeThrough(new DecompressionStream("gzip"));
      return new Response(stream).json();
    },
    watchServices(receive, onError) {
      return onSnapshot(collection(firestore, prefix + "/services"), snapshot => {
        if (!snapshot.metadata.fromCache) receive(snapshot.docChanges().filter(c => c.type !== "removed").map(c => c.doc.data()));
      }, onError);
    },
    async saveService(payload, revision) {
      const ref = doc(firestore, prefix + "/services/" + payload.id);
      try {
        return await runTransaction(firestore, async tx => {
          const current = await tx.get(ref);
          if ((current.exists() ? current.data().revision : 0) !== revision) throw Error("Otro usuario modificó este registro. Vuelve a la lista y ábrelo de nuevo.");
          tx.set(ref, { payload, revision: revision + 1, updatedBy: auth.currentUser.uid, updatedAt: serverTimestamp() });
          return revision + 1;
        });
      } catch (error) {
        if (!error.code) throw error;
        console.error(error);
        throw Error(error.code === "permission-denied" ? "Firebase no permitió guardar el registro." : "No se pudo guardar. Revisa la conexión e inténtalo de nuevo.");
      }
    },
    async login(email, password) {
      const { user: account } = await signInWithEmailAndPassword(auth, email, password);
      return openSession(account);
    },
    async restoreSession() {
      await auth.authStateReady();
      return auth.currentUser ? openSession(auth.currentUser) : null;
    },
    logout: () => signOut(auth),
    resetPassword: email => sendPasswordResetEmail(auth, email),
    reload: load,
    async reserveQuoteNumber(minimum) {
      const ref = doc(firestore, prefix + "/settings/quoteSequence");
      return runTransaction(firestore, async tx => {
        const snapshot = await tx.get(ref);
        const next = Math.max(minimum, (snapshot.data()?.last || 0) + 1);
        tx.set(ref, { last: next });
        return next;
      });
    },
    async reserveClientQuoteNumber(clientId, year, minimum) {
      if (!/^\d{8,11}$/.test(clientId) || !/^20\d{2}$/.test(String(year)) || !Number.isInteger(minimum) || minimum < 1 || minimum > 999999)
        throw Error("Revisa el cliente y la numeración.");
      const ref = doc(firestore, prefix + "/quoteSequences/" + clientId + "-" + year);
      return reserveWithRetry(() => runTransaction(firestore, async tx => {
        const snapshot = await tx.get(ref);
        const next = Math.max(minimum, (snapshot.data()?.last || 0) + 1);
        if (next > 999999) throw Error("La numeración excede el límite.");
        tx.set(ref, { last: next });
        return next;
      }));
    },
    // Una serie por emisor, compartida por todos sus clientes y sin reinicio anual.
    async reserveIssuerQuoteNumber(issuerId, minimum) {
      if (!/^[a-z0-9]{2,20}$/.test(issuerId) || !Number.isInteger(minimum) || minimum < 1 || minimum > 999999)
        throw Error("Revisa el emisor y la numeración.");
      const ref = doc(firestore, prefix + "/quoteSequences/emisor-" + issuerId);
      return reserveWithRetry(() => runTransaction(firestore, async tx => {
        const snapshot = await tx.get(ref);
        const next = Math.max(minimum, (snapshot.data()?.last || 0) + 1);
        if (next > 999999) throw Error("La numeración excede el límite.");
        tx.set(ref, { last: next });
        return next;
      }));
    },
    // Eliminar una cotización (solo gerencia y administración, según las reglas).
    async removeTicket(id) {
      const ref = path("tickets", id);
      await deleteDoc(doc(firestore, ref));
      baseline.delete(ref);
      revisions.delete(ref);
    },
    async saveBankAccounts(bankAccounts) {
      const ref = doc(firestore, prefix + "/settings/quoteLibrary");
      await runTransaction(firestore, async tx => {
        const current = await tx.get(ref);
        tx.set(ref, { ...(current.data() || {}), bankAccounts });
      });
    },
    watch(receive, onError) {
      const stop = groups().map(group =>
        onSnapshot(sourceFor(group), { includeMetadataChanges: true }, snapshot => {
          if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
          receive(group, snapshot.docs.map(snap => ({ path: snap.ref.path, ...snap.data() })));
        }, onError));
      if (user.role !== "tecnico") stop.push(onSnapshot(doc(firestore, prefix + "/settings/quoteLibrary"), snapshot => {
        if (!snapshot.metadata.fromCache) receive("quoteLibrary", snapshot.data() || {});
      }, onError));
      return () => stop.forEach(unsubscribe => unsubscribe());
    },
    mergeRemote(data, group, records) {
      if (group === "quoteLibrary") {
        const changed = JSON.stringify(data.quoteLibrary || {}) !== JSON.stringify(records);
        data.quoteLibrary = records;
        return changed;
      }
      let changed = false;
      const merged = new Map(data[group].map(item => [key(group, item), item]));
      const visible = new Set();
      for (const record of records) {
        visible.add(record.path);
        if (record.revision <= (revisions.get(record.path) || 0)) continue;
        const item = record.payload;
        merged.set(record.path, item);
        baseline.set(record.path, JSON.stringify(item));
        revisions.set(record.path, record.revision);
        changed = true;
      }
      if (group === "tickets") {
        for (const path of merged.keys()) {
          // Un borrador eliminado en otra PC desaparece; lo nuevo aún sin guardar se conserva.
          if (visible.has(path) || (user.role !== "tecnico" && !revisions.has(path))) continue;
          merged.delete(path);
          baseline.delete(path);
          revisions.delete(path);
          changed = true;
        }
      }
      if (changed) data[group] = [...merged.values()];
      return changed;
    },
    async commit(data) {
      if (!user) throw Error("Sesión requerida");
      const changed = items(data).filter(
        (x) => baseline.get(x.path) !== JSON.stringify(x.item),
      );
      if (!changed.length) return;
      if (changed.length > 100)
        throw Error("Divide la operación en lotes más pequeños.");
      for (const x of changed) x.payload = await encode(x.item, x.group);
      const versions = await runTransaction(firestore, async (tx) => {
        const current = await Promise.all(
          changed.map((x) => tx.get(doc(firestore, x.path))),
        );
        const claims = [];
        for (let i = 0; i < changed.length; i++) {
          const x = changed[i],
            s = current[i],
            version = s.exists() ? s.data().revision : 0;
          if (version !== (revisions.get(x.path) || 0))
            throw Error(
              "Otro usuario modificó el registro. Recarga después de exportar tus cambios.",
            );
          if (x.group === "tickets" && x.payload.doc.number) {
            const claimRef = doc(
                firestore,
                prefix + "/invoices/" + x.payload.doc.number,
              ),
              claim = await tx.get(claimRef);
            if (claim.exists() && claim.data().ticketId !== x.payload.id)
              throw Error("El comprobante ya está asociado a otro trabajo.");
            claims.push({ ref: claimRef, ticketId: x.payload.id });
          }
        }
        for (const claim of claims)
          tx.set(claim.ref, { ticketId: claim.ticketId });
        const next = [];
        for (let i = 0; i < changed.length; i++) {
          const x = changed[i],
            revision = (revisions.get(x.path) || 0) + 1;
          tx.set(doc(firestore, x.path), {
            payload: x.payload,
            revision,
            updatedBy: auth.currentUser.uid,
            updatedAt: serverTimestamp(),
          });
          next.push(revision);
        }
        return next;
      });
      changed.forEach((x, i) => {
        baseline.set(x.path, JSON.stringify(x.item));
        revisions.set(x.path, versions[i]);
      });
    },
  };
}
