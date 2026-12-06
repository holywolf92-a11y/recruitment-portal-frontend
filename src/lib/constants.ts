/**
 * Application Constants
 * Centralized configuration for company branding and contact details
 */

export const APP_CONFIG = {
  // Company Branding
  company: {
    name: 'Falisha Manpower Enterprises',
    logo: '/logo.png',
  },

  // Contact Details
  contact: {
    // Business WhatsApp (API) number. Raja Abid's direct line is shown to employers only.
    phone: '+92 330 0491387',
    email: 'falishamanpower4035@gmail.com',
    phone_display: '+92 330 0491387', // Formatted for display
    whatsapp_chat_link: import.meta.env.VITE_WHATSAPP_CHAT_LINK || '',
    whatsapp_chat_number: import.meta.env.VITE_WHATSAPP_CHAT_NUMBER || '+923300491387',
  },

  // Feature Flags
  features: {
    enableEmployerCV: true,
    enableCVParser: true,
    enablePhotoExtraction: true,
  },
};
