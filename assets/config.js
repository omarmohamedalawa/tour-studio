/* Storage config. The tour app talks straight to the storage service from the
   browser; these two values are the public (anon) credentials, not secrets.
   Fill them in after the storage project exists. */
window.TS_CONFIG = {
  supabaseUrl: "",
  anonKey: "",
  bucket: "tours",
  table: "tours"
};
