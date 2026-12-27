/**
 * Cadence's project in Google Cloud. All of this is meant to be public: the client ID works only on
 * this app's address, and the key only opens Google's file list from muz4x4.github.io.
 */
export const GOOGLE_PROJECT = {
  number: '495119962134',
  clientId: '495119962134-6qgv0cf8enbe328b5552ui2o83cg9u0d.apps.googleusercontent.com',
  apiKey: 'AIzaSyC3GsyFUC_2hXXaIynNpGj7LHZ1iNOd_Sw',
};

/** Only the files this app makes, and any she picks for it. It can't see the rest of her Drive. */
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
