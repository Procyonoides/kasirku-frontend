// This file can be replaced during build by using the `fileReplacements` array.
// `ng build` replaces `environment.ts` with `environment.prod.ts`.

// Backend dianggap berjalan di komputer yang sama dengan yang menyajikan aplikasi ini (port 3000).
// Jadi kalau aplikasi dibuka dari tablet lewat http://192.168.1.10:4200, API-nya otomatis
// http://192.168.1.10:3000/api, bukan localhost milik tablet itu sendiri.
const host = typeof window !== 'undefined' && window.location.hostname ? window.location.hostname : 'localhost';

export const environment = {
  production: false,
  apiUrl: `http://${host}:3000/api`
};

/*
 * For easier debugging in development mode, you can import the following file
 * to ignore zone related error stack frames such as `zone.run`, `zoneDelegate.invokeTask`.
 *
 * This import should be commented out in production mode because it will have a negative impact
 * on performance if an error is thrown.
 */
// import 'zone.js/plugins/zone-error';
