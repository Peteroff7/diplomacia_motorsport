/**
 * Gerenciador de Cache de Replay no Dispositivo do Cliente (IndexedDB)
 * 
 * Armazena pacotes de replay comprimidos localmente no navegador do usuário.
 * Vantagens:
 * 1. Zero chamadas de rede e zero consumo de banda do Railway para corridas já assistidas.
 * 2. Carregamento instantâneo do simulador 2D sem latência.
 * 3. Funciona offline (PWA) perfeitamente.
 */

import { CompactReplayPackage } from "./replay-packaging";

const DB_NAME = "dp_replays_db";
const STORE_NAME = "replays";
const DB_VERSION = 1;

let dbPromise: Promise<IDBDatabase> | null = null;

function getDb(): Promise<IDBDatabase> {
  if (typeof window === "undefined" || !window.indexedDB) {
    return Promise.reject(new Error("IndexedDB não suportado neste ambiente"));
  }

  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "raceId" });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  return dbPromise;
}

export async function getCachedReplay(
  raceId: string
): Promise<CompactReplayPackage | null> {
  try {
    const db = await getDb();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(raceId);

      req.onsuccess = () => {
        if (req.result && req.result.pkg) {
          resolve(req.result.pkg as CompactReplayPackage);
        } else {
          resolve(null);
        }
      };

      req.onerror = () => resolve(null);
    });
  } catch {
    // Fallback gracioso para sessionStorage se IndexedDB estiver indisponível
    try {
      if (typeof window !== "undefined") {
        const item = window.sessionStorage.getItem(`dp_replay_${raceId}`);
        return item ? JSON.parse(item) : null;
      }
    } catch {
      // Ignora falhas de storage privado
    }
    return null;
  }
}

export async function setCachedReplay(
  raceId: string,
  pkg: CompactReplayPackage
): Promise<void> {
  try {
    const db = await getDb();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      store.put({
        raceId,
        pkg,
        savedAt: Date.now(),
      });

      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    try {
      if (typeof window !== "undefined") {
        window.sessionStorage.setItem(`dp_replay_${raceId}`, JSON.stringify(pkg));
      }
    } catch {
      // Ignora quota cheia
    }
  }
}

