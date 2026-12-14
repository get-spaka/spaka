/** A file imported as its text, as the app's own code does: electron-vite declares it there. */
declare module "*?raw" {
  const text: string;
  export default text;
}
