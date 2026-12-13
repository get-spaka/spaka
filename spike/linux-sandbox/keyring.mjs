// What Electron's encryption says and gives back: its key comes from a keyring, or is the one everybody knows.
import { safeStorage } from "electron";

const sealed = await safeStorage.encryptStringAsync("a secret");
console.log(
  `===== keyring: desktop ${process.env.XDG_CURRENT_DESKTOP ?? "(none)"}, backend ${safeStorage.getSelectedStorageBackend()}, ` +
    `async available ${await safeStorage.isAsyncEncryptionAvailable()}, sealed starts with ${sealed.subarray(0, 3)}, ${sealed.length} bytes`,
);
