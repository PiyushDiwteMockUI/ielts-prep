'use strict';
/* Settings the owner may change. */
const CONFIG = {
  // Writing answers are sent to this form. Results come back as files in marking/results/.
  markForm: { url: 'https://docs.google.com/forms/d/e/1FAIpQLScqRCS8uJm2nrKtC-9ZlNKXHKwl1X5a7pcNyaRnQTR3ewn4Cg/formResponse', field: 'entry.475625740' },
  // Online backup. Each save is added to a sheet as scrambled text that only the typed name can open.
  backup: {
    url: 'https://docs.google.com/forms/d/e/1FAIpQLSdb5CeTUOHus60r91VYu9TAYUYgtTVBQRMIOvQN-stXeTVIcA/formResponse',
    field: 'entry.939768266',
    sheet: '1aj47n7m28zvzvEymEeMd8R8_EGcLbRySTKwT6vEmRGk'
  },
  // Where the content files live. Open the page with ?fixture=1 to use the small test content instead.
  dataBase: 'data/',
  examSlots: 20
};
