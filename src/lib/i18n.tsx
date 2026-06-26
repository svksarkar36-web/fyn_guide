import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";

export type LangCode = "en" | "hi" | "kn" | "ta" | "te";

export const LANGUAGES: { code: LangCode; label: string }[] = [
  { code: "en", label: "English" },
  { code: "hi", label: "हिन्दी (Hindi)" },
  { code: "kn", label: "ಕನ್ನಡ (Kannada)" },
  { code: "ta", label: "தமிழ் (Tamil)" },
  { code: "te", label: "తెలుగు (Telugu)" },
];

// English is the source of truth. Missing keys in other languages fall back to English.
const en = {
  // header / nav
  nav_my_learning: "My Learning",
  nav_admin: "Admin",
  nav_my_profile: "My Profile",
  nav_sign_out: "Sign out",
  common_loading: "Loading…",

  // learning index
  learning_title: "My Learning",
  learning_subtitle: "Courses assigned to you",
  learning_loading: "Loading your courses…",
  learning_empty: "No courses assigned yet. Check back later.",
  learning_completed: "Completed",
  learning_overdue: "Overdue",
  learning_no_description: "No description",
  learning_videos_count: "{completed}/{total} videos",

  // module player
  player_back: "Back to My Learning",
  player_videos: "Videos",
  player_documents: "Documents",
  player_faqs: "FAQs",
  player_no_videos: "No videos yet",
  player_loading_video: "Loading video…",
  player_view: "View",
  player_download: "Download",
  player_lock_notice: "Skipping ahead is disabled until you complete this video for the first time.",
  player_view_error: "Could not get view link",
  player_download_error: "Could not get download link",

  // profile
  profile_title: "My Profile",
  profile_subtitle: "Manage your account details and preferences.",
  profile_account_details: "Account details",
  profile_account_details_desc: "Your basic account information.",
  profile_role_admin: "Admin",
  profile_role_user: "User",
  profile_member_since: "Member since {date}",
  profile_full_name: "Full name",
  profile_full_name_placeholder: "Your name",
  profile_save: "Save",
  profile_saving: "Saving…",
  profile_email: "Email",
  profile_name_updated: "Name updated",
  profile_language_card: "Language preference",
  profile_language_card_desc: "Choose the language you'd like the app to use.",
  profile_language_label: "Language",
  profile_language_saved: "Language preference saved",
  profile_language_helper: "Your preference is saved and applied across the app.",
  profile_security: "Security",
  profile_security_desc: "Update your password via email reset link.",
  profile_send_reset: "Send password reset email",
  profile_sending_reset: "Sending…",
  profile_reset_sent: "Password reset email sent",
  profile_forgot_link: "Use forgot-password page instead",

  // auth pages
  auth_tagline: "Learn. Operate. Grow.",
  auth_email: "Email",
  auth_password: "Password",
  auth_email_placeholder: "you@fynmobility.com",
  auth_only_fynmobility: "Only @fynmobility.com emails are allowed.",

  login_title: "Sign in",
  login_subtitle: "Use your @fynmobility.com email.",
  login_forgot: "Forgot password?",
  login_submit: "Sign in",
  login_submitting: "Signing in…",
  login_welcome_back: "Welcome back!",
  login_new_here: "New here?",
  login_create_account: "Create an account",

  signup_title: "Create account",
  signup_subtitle: "Only @fynmobility.com emails are accepted.",
  signup_full_name: "Full name",
  signup_submit: "Create account",
  signup_submitting: "Creating…",
  signup_password_too_short: "Password must be at least 8 characters.",
  signup_success: "Account created! You can sign in now.",
  signup_have_account: "Already have an account?",
  signup_sign_in: "Sign in",

  forgot_title: "Forgot password",
  forgot_subtitle: "Enter your email and we'll send you a reset link.",
  forgot_submit: "Send reset link",
  forgot_submitting: "Sending…",
  forgot_sent_toast: "Password reset email sent. Check your inbox.",
  forgot_sent_body: "If an account exists for {email}, you'll receive an email with instructions to reset your password.",
  forgot_back_to_signin: "Back to sign in",

  reset_title: "Reset password",
  reset_subtitle: "Enter your new password below.",
  reset_new_password: "New password",
  reset_confirm_password: "Confirm password",
  reset_submit: "Update password",
  reset_submitting: "Updating…",
  reset_mismatch: "Passwords do not match.",
  reset_too_short: "Password must be at least 6 characters.",
  reset_success: "Password updated successfully!",
  reset_invalid_title: "Invalid or expired link",
  reset_invalid_body: "This password reset link is invalid or has expired.",
  reset_request_new: "Request a new reset link",
} as const;

export type TKey = keyof typeof en;

type Dict = Record<TKey, string>;

const hi: Dict = {
  nav_my_learning: "मेरी पढ़ाई",
  nav_admin: "एडमिन",
  nav_my_profile: "मेरी प्रोफ़ाइल",
  nav_sign_out: "साइन आउट",
  common_loading: "लोड हो रहा है…",

  learning_title: "मेरी पढ़ाई",
  learning_subtitle: "आपको सौंपे गए कोर्स",
  learning_loading: "आपके कोर्स लोड हो रहे हैं…",
  learning_empty: "अभी कोई कोर्स नहीं सौंपा गया है। बाद में देखें।",
  learning_completed: "पूरा हो गया",
  learning_overdue: "देरी से",
  learning_no_description: "कोई विवरण नहीं",
  learning_videos_count: "{completed}/{total} वीडियो",

  player_back: "मेरी पढ़ाई पर वापस",
  player_videos: "वीडियो",
  player_documents: "दस्तावेज़",
  player_faqs: "सामान्य प्रश्न",
  player_no_videos: "अभी कोई वीडियो नहीं",
  player_loading_video: "वीडियो लोड हो रहा है…",
  player_view: "देखें",
  player_download: "डाउनलोड",
  player_lock_notice: "जब तक आप इस वीडियो को पहली बार पूरा नहीं कर लेते, आगे जाना अक्षम है।",
  player_view_error: "व्यू लिंक प्राप्त नहीं हो सका",
  player_download_error: "डाउनलोड लिंक प्राप्त नहीं हो सका",

  profile_title: "मेरी प्रोफ़ाइल",
  profile_subtitle: "अपने खाते की जानकारी और प्राथमिकताएँ प्रबंधित करें।",
  profile_account_details: "खाता विवरण",
  profile_account_details_desc: "आपकी बुनियादी खाता जानकारी।",
  profile_role_admin: "एडमिन",
  profile_role_user: "उपयोगकर्ता",
  profile_member_since: "सदस्य बने {date} से",
  profile_full_name: "पूरा नाम",
  profile_full_name_placeholder: "आपका नाम",
  profile_save: "सहेजें",
  profile_saving: "सहेजा जा रहा है…",
  profile_email: "ईमेल",
  profile_name_updated: "नाम अपडेट हो गया",
  profile_language_card: "भाषा प्राथमिकता",
  profile_language_card_desc: "वह भाषा चुनें जिसमें आप ऐप का उपयोग करना चाहते हैं।",
  profile_language_label: "भाषा",
  profile_language_saved: "भाषा प्राथमिकता सहेजी गई",
  profile_language_helper: "आपकी प्राथमिकता सहेज ली गई है और पूरे ऐप में लागू है।",
  profile_security: "सुरक्षा",
  profile_security_desc: "ईमेल रीसेट लिंक के माध्यम से अपना पासवर्ड अपडेट करें।",
  profile_send_reset: "पासवर्ड रीसेट ईमेल भेजें",
  profile_sending_reset: "भेजा जा रहा है…",
  profile_reset_sent: "पासवर्ड रीसेट ईमेल भेजा गया",
  profile_forgot_link: "इसके बजाय फॉरगॉट-पासवर्ड पेज का उपयोग करें",

  auth_tagline: "सीखें. संचालन करें. आगे बढ़ें.",
  auth_email: "ईमेल",
  auth_password: "पासवर्ड",
  auth_email_placeholder: "you@fynmobility.com",
  auth_only_fynmobility: "केवल @fynmobility.com ईमेल की अनुमति है।",

  login_title: "साइन इन करें",
  login_subtitle: "अपने @fynmobility.com ईमेल का उपयोग करें।",
  login_forgot: "पासवर्ड भूल गए?",
  login_submit: "साइन इन",
  login_submitting: "साइन इन हो रहा है…",
  login_welcome_back: "वापसी पर स्वागत है!",
  login_new_here: "यहाँ नए हैं?",
  login_create_account: "खाता बनाएं",

  signup_title: "खाता बनाएं",
  signup_subtitle: "केवल @fynmobility.com ईमेल स्वीकार किए जाते हैं।",
  signup_full_name: "पूरा नाम",
  signup_submit: "खाता बनाएं",
  signup_submitting: "बनाया जा रहा है…",
  signup_password_too_short: "पासवर्ड कम से कम 8 अक्षरों का होना चाहिए।",
  signup_success: "खाता बन गया! अब आप साइन इन कर सकते हैं।",
  signup_have_account: "पहले से खाता है?",
  signup_sign_in: "साइन इन",

  forgot_title: "पासवर्ड भूल गए",
  forgot_subtitle: "अपना ईमेल दर्ज करें और हम आपको रीसेट लिंक भेजेंगे।",
  forgot_submit: "रीसेट लिंक भेजें",
  forgot_submitting: "भेजा जा रहा है…",
  forgot_sent_toast: "पासवर्ड रीसेट ईमेल भेज दिया गया। अपना इनबॉक्स देखें।",
  forgot_sent_body: "अगर {email} के लिए कोई खाता मौजूद है, तो आपको पासवर्ड रीसेट करने के निर्देशों के साथ एक ईमेल मिलेगा।",
  forgot_back_to_signin: "साइन इन पर वापस",

  reset_title: "पासवर्ड रीसेट करें",
  reset_subtitle: "नीचे अपना नया पासवर्ड दर्ज करें।",
  reset_new_password: "नया पासवर्ड",
  reset_confirm_password: "पासवर्ड की पुष्टि करें",
  reset_submit: "पासवर्ड अपडेट करें",
  reset_submitting: "अपडेट हो रहा है…",
  reset_mismatch: "पासवर्ड मेल नहीं खाते।",
  reset_too_short: "पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।",
  reset_success: "पासवर्ड सफलतापूर्वक अपडेट हो गया!",
  reset_invalid_title: "अमान्य या समाप्त लिंक",
  reset_invalid_body: "यह पासवर्ड रीसेट लिंक अमान्य है या समाप्त हो गया है।",
  reset_request_new: "नया रीसेट लिंक अनुरोध करें",
};

const kn: Dict = {
  nav_my_learning: "ನನ್ನ ಕಲಿಕೆ",
  nav_admin: "ಅಡ್ಮಿನ್",
  nav_my_profile: "ನನ್ನ ಪ್ರೊಫೈಲ್",
  nav_sign_out: "ಸೈನ್ ಔಟ್",
  common_loading: "ಲೋಡ್ ಆಗುತ್ತಿದೆ…",

  learning_title: "ನನ್ನ ಕಲಿಕೆ",
  learning_subtitle: "ನಿಮಗೆ ನಿಯೋಜಿಸಿದ ಕೋರ್ಸ್‌ಗಳು",
  learning_loading: "ನಿಮ್ಮ ಕೋರ್ಸ್‌ಗಳನ್ನು ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ…",
  learning_empty: "ಇನ್ನೂ ಯಾವುದೇ ಕೋರ್ಸ್ ನಿಯೋಜಿಸಲಾಗಿಲ್ಲ. ನಂತರ ಪರಿಶೀಲಿಸಿ.",
  learning_completed: "ಪೂರ್ಣಗೊಂಡಿದೆ",
  learning_overdue: "ತಡವಾಗಿದೆ",
  learning_no_description: "ಯಾವುದೇ ವಿವರಣೆ ಇಲ್ಲ",
  learning_videos_count: "{completed}/{total} ವೀಡಿಯೊಗಳು",

  player_back: "ನನ್ನ ಕಲಿಕೆಗೆ ಹಿಂತಿರುಗಿ",
  player_videos: "ವೀಡಿಯೊಗಳು",
  player_documents: "ದಾಖಲೆಗಳು",
  player_faqs: "ಸಾಮಾನ್ಯ ಪ್ರಶ್ನೆಗಳು",
  player_no_videos: "ಇನ್ನೂ ಯಾವುದೇ ವೀಡಿಯೊ ಇಲ್ಲ",
  player_loading_video: "ವೀಡಿಯೊ ಲೋಡ್ ಆಗುತ್ತಿದೆ…",
  player_view: "ವೀಕ್ಷಿಸಿ",
  player_download: "ಡೌನ್‌ಲೋಡ್",
  player_lock_notice: "ಈ ವೀಡಿಯೊವನ್ನು ಮೊದಲ ಬಾರಿ ಪೂರ್ಣಗೊಳಿಸುವವರೆಗೆ ಮುಂದೆ ಸ್ಕಿಪ್ ಮಾಡುವುದು ನಿಷ್ಕ್ರಿಯವಾಗಿದೆ.",
  player_view_error: "ವೀಕ್ಷಣಾ ಲಿಂಕ್ ಪಡೆಯಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ",
  player_download_error: "ಡೌನ್‌ಲೋಡ್ ಲಿಂಕ್ ಪಡೆಯಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ",

  profile_title: "ನನ್ನ ಪ್ರೊಫೈಲ್",
  profile_subtitle: "ನಿಮ್ಮ ಖಾತೆಯ ವಿವರಗಳು ಮತ್ತು ಆದ್ಯತೆಗಳನ್ನು ನಿರ್ವಹಿಸಿ.",
  profile_account_details: "ಖಾತೆ ವಿವರಗಳು",
  profile_account_details_desc: "ನಿಮ್ಮ ಮೂಲ ಖಾತೆ ಮಾಹಿತಿ.",
  profile_role_admin: "ಅಡ್ಮಿನ್",
  profile_role_user: "ಬಳಕೆದಾರ",
  profile_member_since: "{date} ರಿಂದ ಸದಸ್ಯ",
  profile_full_name: "ಪೂರ್ಣ ಹೆಸರು",
  profile_full_name_placeholder: "ನಿಮ್ಮ ಹೆಸರು",
  profile_save: "ಉಳಿಸಿ",
  profile_saving: "ಉಳಿಸಲಾಗುತ್ತಿದೆ…",
  profile_email: "ಇಮೇಲ್",
  profile_name_updated: "ಹೆಸರು ಅಪ್‌ಡೇಟ್ ಆಗಿದೆ",
  profile_language_card: "ಭಾಷಾ ಆದ್ಯತೆ",
  profile_language_card_desc: "ನೀವು ಆಪ್‌ ಬಳಸಲು ಬಯಸುವ ಭಾಷೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ.",
  profile_language_label: "ಭಾಷೆ",
  profile_language_saved: "ಭಾಷಾ ಆದ್ಯತೆ ಉಳಿಸಲಾಗಿದೆ",
  profile_language_helper: "ನಿಮ್ಮ ಆದ್ಯತೆ ಉಳಿಸಲಾಗಿದೆ ಮತ್ತು ಸಂಪೂರ್ಣ ಆಪ್‌ನಲ್ಲಿ ಅನ್ವಯಿಸಲಾಗಿದೆ.",
  profile_security: "ಭದ್ರತೆ",
  profile_security_desc: "ಇಮೇಲ್ ರೀಸೆಟ್ ಲಿಂಕ್ ಮೂಲಕ ನಿಮ್ಮ ಪಾಸ್‌ವರ್ಡ್ ಅಪ್‌ಡೇಟ್ ಮಾಡಿ.",
  profile_send_reset: "ಪಾಸ್‌ವರ್ಡ್ ರೀಸೆಟ್ ಇಮೇಲ್ ಕಳುಹಿಸಿ",
  profile_sending_reset: "ಕಳುಹಿಸಲಾಗುತ್ತಿದೆ…",
  profile_reset_sent: "ಪಾಸ್‌ವರ್ಡ್ ರೀಸೆಟ್ ಇಮೇಲ್ ಕಳುಹಿಸಲಾಗಿದೆ",
  profile_forgot_link: "ಬದಲಿಗೆ ಫಾರ್ಗಾಟ್-ಪಾಸ್‌ವರ್ಡ್ ಪುಟ ಬಳಸಿ",

  auth_tagline: "ಕಲಿಯಿರಿ. ನಿರ್ವಹಿಸಿ. ಬೆಳೆಯಿರಿ.",
  auth_email: "ಇಮೇಲ್",
  auth_password: "ಪಾಸ್‌ವರ್ಡ್",
  auth_email_placeholder: "you@fynmobility.com",
  auth_only_fynmobility: "ಕೇವಲ @fynmobility.com ಇಮೇಲ್‌ಗಳಿಗೆ ಅವಕಾಶವಿದೆ.",

  login_title: "ಸೈನ್ ಇನ್",
  login_subtitle: "ನಿಮ್ಮ @fynmobility.com ಇಮೇಲ್ ಬಳಸಿ.",
  login_forgot: "ಪಾಸ್‌ವರ್ಡ್ ಮರೆತಿರಾ?",
  login_submit: "ಸೈನ್ ಇನ್",
  login_submitting: "ಸೈನ್ ಇನ್ ಆಗುತ್ತಿದೆ…",
  login_welcome_back: "ಮತ್ತೆ ಸ್ವಾಗತ!",
  login_new_here: "ಹೊಸಬರೇ?",
  login_create_account: "ಖಾತೆ ರಚಿಸಿ",

  signup_title: "ಖಾತೆ ರಚಿಸಿ",
  signup_subtitle: "ಕೇವಲ @fynmobility.com ಇಮೇಲ್‌ಗಳನ್ನು ಸ್ವೀಕರಿಸಲಾಗುತ್ತದೆ.",
  signup_full_name: "ಪೂರ್ಣ ಹೆಸರು",
  signup_submit: "ಖಾತೆ ರಚಿಸಿ",
  signup_submitting: "ರಚಿಸಲಾಗುತ್ತಿದೆ…",
  signup_password_too_short: "ಪಾಸ್‌ವರ್ಡ್ ಕನಿಷ್ಠ 8 ಅಕ್ಷರಗಳಿರಬೇಕು.",
  signup_success: "ಖಾತೆ ರಚಿಸಲಾಗಿದೆ! ಈಗ ನೀವು ಸೈನ್ ಇನ್ ಮಾಡಬಹುದು.",
  signup_have_account: "ಈಗಾಗಲೇ ಖಾತೆ ಇದೆಯೇ?",
  signup_sign_in: "ಸೈನ್ ಇನ್",

  forgot_title: "ಪಾಸ್‌ವರ್ಡ್ ಮರೆತಿರಾ",
  forgot_subtitle: "ನಿಮ್ಮ ಇಮೇಲ್ ನಮೂದಿಸಿ ಮತ್ತು ನಾವು ರೀಸೆಟ್ ಲಿಂಕ್ ಕಳುಹಿಸುತ್ತೇವೆ.",
  forgot_submit: "ರೀಸೆಟ್ ಲಿಂಕ್ ಕಳುಹಿಸಿ",
  forgot_submitting: "ಕಳುಹಿಸಲಾಗುತ್ತಿದೆ…",
  forgot_sent_toast: "ಪಾಸ್‌ವರ್ಡ್ ರೀಸೆಟ್ ಇಮೇಲ್ ಕಳುಹಿಸಲಾಗಿದೆ. ನಿಮ್ಮ ಇನ್‌ಬಾಕ್ಸ್ ನೋಡಿ.",
  forgot_sent_body: "{email} ಗಾಗಿ ಖಾತೆ ಇದ್ದರೆ, ಪಾಸ್‌ವರ್ಡ್ ರೀಸೆಟ್ ಮಾಡಲು ಸೂಚನೆಗಳೊಂದಿಗೆ ಇಮೇಲ್ ಬರುತ್ತದೆ.",
  forgot_back_to_signin: "ಸೈನ್ ಇನ್‌ಗೆ ಹಿಂತಿರುಗಿ",

  reset_title: "ಪಾಸ್‌ವರ್ಡ್ ರೀಸೆಟ್ ಮಾಡಿ",
  reset_subtitle: "ಕೆಳಗೆ ನಿಮ್ಮ ಹೊಸ ಪಾಸ್‌ವರ್ಡ್ ನಮೂದಿಸಿ.",
  reset_new_password: "ಹೊಸ ಪಾಸ್‌ವರ್ಡ್",
  reset_confirm_password: "ಪಾಸ್‌ವರ್ಡ್ ದೃಢೀಕರಿಸಿ",
  reset_submit: "ಪಾಸ್‌ವರ್ಡ್ ಅಪ್‌ಡೇಟ್",
  reset_submitting: "ಅಪ್‌ಡೇಟ್ ಆಗುತ್ತಿದೆ…",
  reset_mismatch: "ಪಾಸ್‌ವರ್ಡ್‌ಗಳು ಹೊಂದಿಕೆಯಾಗುತ್ತಿಲ್ಲ.",
  reset_too_short: "ಪಾಸ್‌ವರ್ಡ್ ಕನಿಷ್ಠ 6 ಅಕ್ಷರಗಳಿರಬೇಕು.",
  reset_success: "ಪಾಸ್‌ವರ್ಡ್ ಯಶಸ್ವಿಯಾಗಿ ಅಪ್‌ಡೇಟ್ ಆಗಿದೆ!",
  reset_invalid_title: "ಅಮಾನ್ಯ ಅಥವಾ ಮುಗಿದ ಲಿಂಕ್",
  reset_invalid_body: "ಈ ಪಾಸ್‌ವರ್ಡ್ ರೀಸೆಟ್ ಲಿಂಕ್ ಅಮಾನ್ಯವಾಗಿದೆ ಅಥವಾ ಮುಗಿದಿದೆ.",
  reset_request_new: "ಹೊಸ ರೀಸೆಟ್ ಲಿಂಕ್ ವಿನಂತಿಸಿ",
};

const ta: Dict = {
  nav_my_learning: "எனது கற்றல்",
  nav_admin: "நிர்வாகி",
  nav_my_profile: "எனது சுயவிவரம்",
  nav_sign_out: "வெளியேறு",
  common_loading: "ஏற்றுகிறது…",

  learning_title: "எனது கற்றல்",
  learning_subtitle: "உங்களுக்கு ஒதுக்கப்பட்ட பாடநெறிகள்",
  learning_loading: "உங்கள் பாடநெறிகள் ஏற்றப்படுகின்றன…",
  learning_empty: "இன்னும் எந்த பாடநெறியும் ஒதுக்கப்படவில்லை. பிறகு பாருங்கள்.",
  learning_completed: "முடிந்தது",
  learning_overdue: "தாமதம்",
  learning_no_description: "விளக்கம் இல்லை",
  learning_videos_count: "{completed}/{total} வீடியோக்கள்",

  player_back: "எனது கற்றலுக்குத் திரும்பு",
  player_videos: "வீடியோக்கள்",
  player_documents: "ஆவணங்கள்",
  player_faqs: "அடிக்கடி கேட்கப்படும் கேள்விகள்",
  player_no_videos: "இன்னும் வீடியோக்கள் இல்லை",
  player_loading_video: "வீடியோ ஏற்றப்படுகிறது…",
  player_view: "பார்",
  player_download: "பதிவிறக்கம்",
  player_lock_notice: "இந்த வீடியோவை முதல் முறையாக நிறைவு செய்யும் வரை முன்னோக்கி தாவ முடியாது.",
  player_view_error: "பார்வை இணைப்பைப் பெற முடியவில்லை",
  player_download_error: "பதிவிறக்க இணைப்பைப் பெற முடியவில்லை",

  profile_title: "எனது சுயவிவரம்",
  profile_subtitle: "உங்கள் கணக்கு விவரங்களையும் விருப்பங்களையும் நிர்வகிக்கவும்.",
  profile_account_details: "கணக்கு விவரங்கள்",
  profile_account_details_desc: "உங்கள் அடிப்படை கணக்கு தகவல்.",
  profile_role_admin: "நிர்வாகி",
  profile_role_user: "பயனர்",
  profile_member_since: "{date} முதல் உறுப்பினர்",
  profile_full_name: "முழு பெயர்",
  profile_full_name_placeholder: "உங்கள் பெயர்",
  profile_save: "சேமி",
  profile_saving: "சேமிக்கிறது…",
  profile_email: "மின்னஞ்சல்",
  profile_name_updated: "பெயர் புதுப்பிக்கப்பட்டது",
  profile_language_card: "மொழி விருப்பம்",
  profile_language_card_desc: "ஆப்ஸை எந்த மொழியில் பயன்படுத்த விரும்புகிறீர்கள் என்பதைத் தேர்வுசெய்க.",
  profile_language_label: "மொழி",
  profile_language_saved: "மொழி விருப்பம் சேமிக்கப்பட்டது",
  profile_language_helper: "உங்கள் விருப்பம் சேமிக்கப்பட்டு ஆப்ஸ் முழுவதும் பயன்படுத்தப்படுகிறது.",
  profile_security: "பாதுகாப்பு",
  profile_security_desc: "மின்னஞ்சல் மீட்டமைப்பு இணைப்பு வழியாக கடவுச்சொல்லை புதுப்பிக்கவும்.",
  profile_send_reset: "கடவுச்சொல் மீட்டமைப்பு மின்னஞ்சல் அனுப்பு",
  profile_sending_reset: "அனுப்புகிறது…",
  profile_reset_sent: "கடவுச்சொல் மீட்டமைப்பு மின்னஞ்சல் அனுப்பப்பட்டது",
  profile_forgot_link: "மாற்றாக கடவுச்சொல் மறந்த பக்கத்தைப் பயன்படுத்தவும்",

  auth_tagline: "கற்று. செயல்படுத்து. வளர்.",
  auth_email: "மின்னஞ்சல்",
  auth_password: "கடவுச்சொல்",
  auth_email_placeholder: "you@fynmobility.com",
  auth_only_fynmobility: "@fynmobility.com மின்னஞ்சல்கள் மட்டுமே அனுமதிக்கப்படுகின்றன.",

  login_title: "உள்நுழைக",
  login_subtitle: "உங்கள் @fynmobility.com மின்னஞ்சலைப் பயன்படுத்தவும்.",
  login_forgot: "கடவுச்சொல் மறந்தீர்களா?",
  login_submit: "உள்நுழைக",
  login_submitting: "உள்நுழைகிறது…",
  login_welcome_back: "மீண்டும் வரவேற்கிறோம்!",
  login_new_here: "புதியவரா?",
  login_create_account: "கணக்கை உருவாக்கு",

  signup_title: "கணக்கை உருவாக்கு",
  signup_subtitle: "@fynmobility.com மின்னஞ்சல்கள் மட்டுமே ஏற்றுக்கொள்ளப்படுகின்றன.",
  signup_full_name: "முழு பெயர்",
  signup_submit: "கணக்கை உருவாக்கு",
  signup_submitting: "உருவாக்குகிறது…",
  signup_password_too_short: "கடவுச்சொல் குறைந்தது 8 எழுத்துகள் இருக்க வேண்டும்.",
  signup_success: "கணக்கு உருவாக்கப்பட்டது! இப்போது உள்நுழையலாம்.",
  signup_have_account: "ஏற்கனவே கணக்கு உள்ளதா?",
  signup_sign_in: "உள்நுழைக",

  forgot_title: "கடவுச்சொல் மறந்தது",
  forgot_subtitle: "உங்கள் மின்னஞ்சலை உள்ளிடவும், நாங்கள் மீட்டமைப்பு இணைப்பை அனுப்புவோம்.",
  forgot_submit: "மீட்டமைப்பு இணைப்பை அனுப்பு",
  forgot_submitting: "அனுப்புகிறது…",
  forgot_sent_toast: "கடவுச்சொல் மீட்டமைப்பு மின்னஞ்சல் அனுப்பப்பட்டது. உங்கள் இன்பாக்ஸைப் பாருங்கள்.",
  forgot_sent_body: "{email} க்கான கணக்கு இருந்தால், கடவுச்சொல்லை மீட்டமைக்கும் அறிவுறுத்தல்களுடன் மின்னஞ்சல் கிடைக்கும்.",
  forgot_back_to_signin: "உள்நுழைவுக்குத் திரும்பு",

  reset_title: "கடவுச்சொல்லை மீட்டமை",
  reset_subtitle: "கீழே உங்கள் புதிய கடவுச்சொல்லை உள்ளிடவும்.",
  reset_new_password: "புதிய கடவுச்சொல்",
  reset_confirm_password: "கடவுச்சொல்லை உறுதிப்படுத்து",
  reset_submit: "கடவுச்சொல்லைப் புதுப்பி",
  reset_submitting: "புதுப்பிக்கிறது…",
  reset_mismatch: "கடவுச்சொற்கள் பொருந்தவில்லை.",
  reset_too_short: "கடவுச்சொல் குறைந்தது 6 எழுத்துகள் இருக்க வேண்டும்.",
  reset_success: "கடவுச்சொல் வெற்றிகரமாக புதுப்பிக்கப்பட்டது!",
  reset_invalid_title: "தவறான அல்லது காலாவதியான இணைப்பு",
  reset_invalid_body: "இந்த கடவுச்சொல் மீட்டமைப்பு இணைப்பு தவறானது அல்லது காலாவதியானது.",
  reset_request_new: "புதிய மீட்டமைப்பு இணைப்பைக் கோர்",
};

const te: Dict = {
  nav_my_learning: "నా అభ్యాసం",
  nav_admin: "అడ్మిన్",
  nav_my_profile: "నా ప్రొఫైల్",
  nav_sign_out: "సైన్ అవుట్",
  common_loading: "లోడ్ అవుతోంది…",

  learning_title: "నా అభ్యాసం",
  learning_subtitle: "మీకు కేటాయించిన కోర్సులు",
  learning_loading: "మీ కోర్సులు లోడ్ అవుతున్నాయి…",
  learning_empty: "ఇంకా ఏ కోర్సు కేటాయించబడలేదు. తరువాత చూడండి.",
  learning_completed: "పూర్తయింది",
  learning_overdue: "ఆలస్యం",
  learning_no_description: "వివరణ లేదు",
  learning_videos_count: "{completed}/{total} వీడియోలు",

  player_back: "నా అభ్యాసానికి తిరిగి",
  player_videos: "వీడియోలు",
  player_documents: "పత్రాలు",
  player_faqs: "తరచుగా అడిగే ప్రశ్నలు",
  player_no_videos: "ఇంకా వీడియోలు లేవు",
  player_loading_video: "వీడియో లోడ్ అవుతోంది…",
  player_view: "చూడు",
  player_download: "డౌన్‌లోడ్",
  player_lock_notice: "ఈ వీడియోను మొదటిసారి పూర్తి చేసే వరకు ముందుకు దాటడం నిలిపివేయబడింది.",
  player_view_error: "వీక్షణ లింక్ పొందలేకపోయాము",
  player_download_error: "డౌన్‌లోడ్ లింక్ పొందలేకపోయాము",

  profile_title: "నా ప్రొఫైల్",
  profile_subtitle: "మీ ఖాతా వివరాలు మరియు ప్రాధాన్యతలను నిర్వహించండి.",
  profile_account_details: "ఖాతా వివరాలు",
  profile_account_details_desc: "మీ ప్రాథమిక ఖాతా సమాచారం.",
  profile_role_admin: "అడ్మిన్",
  profile_role_user: "వినియోగదారు",
  profile_member_since: "{date} నుండి సభ్యుడు",
  profile_full_name: "పూర్తి పేరు",
  profile_full_name_placeholder: "మీ పేరు",
  profile_save: "సేవ్ చేయి",
  profile_saving: "సేవ్ చేస్తోంది…",
  profile_email: "ఇమెయిల్",
  profile_name_updated: "పేరు అప్‌డేట్ అయింది",
  profile_language_card: "భాషా ప్రాధాన్యత",
  profile_language_card_desc: "మీరు యాప్‌ను ఉపయోగించాలనుకుంటున్న భాషను ఎంచుకోండి.",
  profile_language_label: "భాష",
  profile_language_saved: "భాషా ప్రాధాన్యత సేవ్ అయింది",
  profile_language_helper: "మీ ప్రాధాన్యత సేవ్ చేయబడింది మరియు మొత్తం యాప్‌లో వర్తింపజేయబడింది.",
  profile_security: "భద్రత",
  profile_security_desc: "ఇమెయిల్ రీసెట్ లింక్ ద్వారా మీ పాస్‌వర్డ్‌ను అప్‌డేట్ చేయండి.",
  profile_send_reset: "పాస్‌వర్డ్ రీసెట్ ఇమెయిల్ పంపండి",
  profile_sending_reset: "పంపుతోంది…",
  profile_reset_sent: "పాస్‌వర్డ్ రీసెట్ ఇమెయిల్ పంపబడింది",
  profile_forgot_link: "బదులుగా ఫర్‌గాట్-పాస్‌వర్డ్ పేజీని ఉపయోగించండి",

  auth_tagline: "నేర్చుకో. నడపండి. ఎదగండి.",
  auth_email: "ఇమెయిల్",
  auth_password: "పాస్‌వర్డ్",
  auth_email_placeholder: "you@fynmobility.com",
  auth_only_fynmobility: "కేవలం @fynmobility.com ఇమెయిల్‌లు మాత్రమే అనుమతించబడతాయి.",

  login_title: "సైన్ ఇన్",
  login_subtitle: "మీ @fynmobility.com ఇమెయిల్‌ను ఉపయోగించండి.",
  login_forgot: "పాస్‌వర్డ్ మర్చిపోయారా?",
  login_submit: "సైన్ ఇన్",
  login_submitting: "సైన్ ఇన్ అవుతోంది…",
  login_welcome_back: "తిరిగి స్వాగతం!",
  login_new_here: "కొత్తవారా?",
  login_create_account: "ఖాతా సృష్టించండి",

  signup_title: "ఖాతా సృష్టించండి",
  signup_subtitle: "కేవలం @fynmobility.com ఇమెయిల్‌లు మాత్రమే అంగీకరించబడతాయి.",
  signup_full_name: "పూర్తి పేరు",
  signup_submit: "ఖాతా సృష్టించండి",
  signup_submitting: "సృష్టిస్తోంది…",
  signup_password_too_short: "పాస్‌వర్డ్ కనీసం 8 అక్షరాలు ఉండాలి.",
  signup_success: "ఖాతా సృష్టించబడింది! ఇప్పుడు మీరు సైన్ ఇన్ చేయవచ్చు.",
  signup_have_account: "ఇప్పటికే ఖాతా ఉందా?",
  signup_sign_in: "సైన్ ఇన్",

  forgot_title: "పాస్‌వర్డ్ మర్చిపోయారు",
  forgot_subtitle: "మీ ఇమెయిల్‌ను నమోదు చేయండి, మేము రీసెట్ లింక్ పంపుతాము.",
  forgot_submit: "రీసెట్ లింక్ పంపండి",
  forgot_submitting: "పంపుతోంది…",
  forgot_sent_toast: "పాస్‌వర్డ్ రీసెట్ ఇమెయిల్ పంపబడింది. మీ ఇన్‌బాక్స్‌ను తనిఖీ చేయండి.",
  forgot_sent_body: "{email} కోసం ఖాతా ఉంటే, పాస్‌వర్డ్ రీసెట్ చేయడానికి సూచనలతో ఇమెయిల్ వస్తుంది.",
  forgot_back_to_signin: "సైన్ ఇన్‌కి తిరిగి",

  reset_title: "పాస్‌వర్డ్ రీసెట్",
  reset_subtitle: "క్రింద మీ కొత్త పాస్‌వర్డ్‌ను నమోదు చేయండి.",
  reset_new_password: "కొత్త పాస్‌వర్డ్",
  reset_confirm_password: "పాస్‌వర్డ్‌ను నిర్ధారించండి",
  reset_submit: "పాస్‌వర్డ్ అప్‌డేట్ చేయండి",
  reset_submitting: "అప్‌డేట్ అవుతోంది…",
  reset_mismatch: "పాస్‌వర్డ్‌లు సరిపోలడం లేదు.",
  reset_too_short: "పాస్‌వర్డ్ కనీసం 6 అక్షరాలు ఉండాలి.",
  reset_success: "పాస్‌వర్డ్ విజయవంతంగా అప్‌డేట్ అయింది!",
  reset_invalid_title: "చెల్లని లేదా గడువు ముగిసిన లింక్",
  reset_invalid_body: "ఈ పాస్‌వర్డ్ రీసెట్ లింక్ చెల్లదు లేదా గడువు ముగిసింది.",
  reset_request_new: "కొత్త రీసెట్ లింక్‌ను అభ్యర్థించండి",
};

const dictionaries: Record<LangCode, Dict> = { en, hi, kn, ta, te };

type Ctx = {
  language: LangCode;
  setLanguage: (lang: LangCode) => Promise<void>;
  t: (key: TKey, vars?: Record<string, string | number>) => string;
};

const LanguageContext = createContext<Ctx>({
  language: "en",
  setLanguage: async () => {},
  t: (key) => en[key],
});

function isLangCode(v: unknown): v is LangCode {
  return v === "en" || v === "hi" || v === "kn" || v === "ta" || v === "te";
}

function readInitial(): LangCode {
  if (typeof window === "undefined") return "en";
  try {
    const v = window.localStorage.getItem("preferred_language");
    if (isLangCode(v)) return v;
  } catch {}
  return "en";
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [language, setLanguageState] = useState<LangCode>(readInitial);

  // Hydrate from profile once user is known.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from("profiles")
        .select("preferred_language")
        .eq("id", user.id)
        .maybeSingle();
      if (cancelled) return;
      const v = data?.preferred_language;
      if (isLangCode(v)) {
        setLanguageState(v);
        try {
          window.localStorage.setItem("preferred_language", v);
        } catch {}
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const setLanguage = async (lang: LangCode) => {
    setLanguageState(lang);
    try {
      window.localStorage.setItem("preferred_language", lang);
    } catch {}
    if (user) {
      await supabase
        .from("profiles")
        .update({ preferred_language: lang })
        .eq("id", user.id);
    }
  };

  const t = (key: TKey, vars?: Record<string, string | number>) => {
    const dict = dictionaries[language] ?? en;
    let str = (dict[key] as string | undefined) ?? en[key];
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        str = str.replaceAll(`{${k}}`, String(v));
      }
    }
    return str;
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useT() {
  return useContext(LanguageContext);
}
