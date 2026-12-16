export type LanguageCode = 'en' | 'hi' | 'bn' | 'te' | 'mr' | 'ta' | 'gu' | 'kn';

export interface LanguageDefinition {
  code: LanguageCode;
  name: string;
  nativeName: string;
  shortLabel: string;
  speechLang: string;
}

export const SUPPORTED_LANGUAGES: LanguageDefinition[] = [
  { code: 'en', name: 'English', nativeName: 'English', shortLabel: 'EN', speechLang: 'en-IN' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', shortLabel: 'हि', speechLang: 'hi-IN' },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা', shortLabel: 'বা', speechLang: 'bn-IN' },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు', shortLabel: 'తె', speechLang: 'te-IN' },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी', shortLabel: 'म', speechLang: 'mr-IN' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', shortLabel: 'த', speechLang: 'ta-IN' },
  { code: 'gu', name: 'Gujarati', nativeName: 'ગુજરાતી', shortLabel: 'ગુ', speechLang: 'gu-IN' },
  { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ', shortLabel: 'ಕ', speechLang: 'kn-IN' },
];

export type TranslationKey =
  | 'brandName'
  | 'navFind'
  | 'navDonors'
  | 'navGroups'
  | 'navHospitals'
  | 'navLab3d'
  | 'sosButton'
  | 'voiceButton'
  | 'listening'
  | 'signIn'
  | 'signOut'
  | 'languageLabel'
  | 'kpiRegisteredDonors'
  | 'kpiEligibleNow'
  | 'kpiIndiaDistricts'
  | 'kpiOpenAlerts'
  | 'actionBroadcastSos'
  | 'actionNearbyHospitals'
  | 'actionRegisterDonor'
  | 'actionHospitalDesk'
  | 'mainBloodTypes'
  | 'rareBloodTypes'
  | 'safeDonors'
  | 'filterCityPlaceholder'
  | 'availableNowOnly'
  | 'requestFromHospital'
  | 'hideHospitalRequest'
  | 'call'
  | 'whatsapp'
  | 'exactMatch'
  | 'compatibleDonor'
  | 'availableNow'
  | 'resetFilters'
  | 'assistantTitle'
  | 'assistantChatTab'
  | 'assistantVoiceTab'
  | 'assistantVoiceSelector'
  | 'assistantStartVoice'
  | 'assistantEndVoice'
  | 'assistantMuteMic'
  | 'assistantUnmuteMic'
  | 'assistantPlaceholder'
  | 'aiVoiceButton'
  | 'hospitalsTitle'
  | 'createBloodRequest'
  | 'bloodRequests'
  | 'notificationLog'
  | 'hospitalDirectory'
  | 'addHospital'
  | 'becomeDonorTitle'
  | 'bloodGroupsTitle';

type Dictionary = Record<TranslationKey, string>;

const EN: Dictionary = {
  brandName: 'Blood Donor Finder',
  navFind: 'Find Blood',
  navDonors: 'Donors',
  navGroups: 'Blood Groups',
  navHospitals: 'Hospitals',
  navLab3d: '3D Lab',
  sosButton: 'SOS',
  voiceButton: 'Voice',
  listening: 'Listening',
  signIn: 'Sign in',
  signOut: 'Sign out',
  languageLabel: 'Language',
  kpiRegisteredDonors: 'Registered donors',
  kpiEligibleNow: 'Eligible right now',
  kpiIndiaDistricts: 'India districts covered',
  kpiOpenAlerts: 'Active alerts & requests',
  actionBroadcastSos: 'Emergency SOS Broadcast',
  actionNearbyHospitals: 'Nearby Hospitals',
  actionRegisterDonor: 'Become a Donor',
  actionHospitalDesk: 'Hospital Desk',
  mainBloodTypes: 'Main blood types (ABO + Rh)',
  rareBloodTypes: 'Rare & very rare blood types (17)',
  safeDonors: 'Safe donors',
  filterCityPlaceholder: 'Filter by city (e.g. Mumbai, Delhi)',
  availableNowOnly: 'Available now only',
  requestFromHospital: 'Request from hospital',
  hideHospitalRequest: 'Hide hospital request',
  call: 'Call',
  whatsapp: 'WhatsApp',
  exactMatch: 'Exact match',
  compatibleDonor: 'Compatible donor',
  availableNow: 'Available now',
  resetFilters: 'Reset filters',
  assistantTitle: 'Clinical & Voice Assistant',
  assistantChatTab: 'Chat & Search',
  assistantVoiceTab: 'Voice (Live)',
  assistantVoiceSelector: 'Assistant voice',
  assistantStartVoice: 'Start voice conversation',
  assistantEndVoice: 'End',
  assistantMuteMic: 'Mute mic',
  assistantUnmuteMic: 'Unmute mic',
  assistantPlaceholder: 'Ask about compatibility, rare types, or eligibility…',
  aiVoiceButton: 'AI & Voice',
  hospitalsTitle: 'Hospitals & Blood Dispatch',
  createBloodRequest: 'Create blood request',
  bloodRequests: 'Blood requests',
  notificationLog: 'Notification log',
  hospitalDirectory: 'India hospital blood bank directory',
  addHospital: 'Add hospital',
  becomeDonorTitle: 'Donor Registry & Eligibility',
  bloodGroupsTitle: 'All 25 Blood Groups',
};

const HI: Dictionary = {
  brandName: 'ब्लड डोनर फाइंडर',
  navFind: 'रक्त खोजें',
  navDonors: 'रक्तदाता',
  navGroups: 'ब्लड ग्रुप',
  navHospitals: 'अस्पताल',
  navLab3d: '3D लैब',
  sosButton: 'आपातकाल SOS',
  voiceButton: 'वॉइस',
  listening: 'सुन रहा है',
  signIn: 'साइन इन',
  signOut: 'साइन आउट',
  languageLabel: 'भाषा',
  kpiRegisteredDonors: 'पंजीकृत रक्तदाता',
  kpiEligibleNow: 'अभी दान के लिए पात्र',
  kpiIndiaDistricts: 'भारत के जिले',
  kpiOpenAlerts: 'सक्रिय अलर्ट व अनुरोध',
  actionBroadcastSos: 'आपातकालीन SOS भेजें',
  actionNearbyHospitals: 'नजदीकी अस्पताल',
  actionRegisterDonor: 'रक्तदाता बनें',
  actionHospitalDesk: 'अस्पताल डेस्क',
  mainBloodTypes: 'मुख्य ब्लड ग्रुप (ABO + Rh)',
  rareBloodTypes: 'दुर्लभ ब्लड ग्रुप (17)',
  safeDonors: 'सुरक्षित रक्तदाता',
  filterCityPlaceholder: 'शहर से खोजें (जैसे मुंबई, दिल्ली)',
  availableNowOnly: 'केवल अभी उपलब्ध',
  requestFromHospital: 'अस्पताल से अनुरोध करें',
  hideHospitalRequest: 'अनुरोध छिपाएं',
  call: 'कॉल करें',
  whatsapp: 'व्हाट्सऐप',
  exactMatch: 'सटीक मिलान',
  compatibleDonor: 'संगत रक्तदाता',
  availableNow: 'अभी उपलब्ध',
  resetFilters: 'फ़िल्टर रीसेट करें',
  assistantTitle: 'क्लिनिकल व वॉइस सहायक',
  assistantChatTab: 'चैट व खोज',
  assistantVoiceTab: 'वॉइस (लाइव)',
  assistantVoiceSelector: 'सहायक की आवाज़',
  assistantStartVoice: 'वॉइस बातचीत शुरू करें',
  assistantEndVoice: 'समाप्त करें',
  assistantMuteMic: 'माइक म्यूट',
  assistantUnmuteMic: 'माइक चालू करें',
  assistantPlaceholder: 'ब्लड ग्रुप मिलान, दुर्लभ प्रकार या पात्रता पूछें…',
  aiVoiceButton: 'AI व वॉइस',
  hospitalsTitle: 'अस्पताल और रक्त डिस्पैच',
  createBloodRequest: 'रक्त अनुरोध बनाएं',
  bloodRequests: 'रक्त अनुरोध',
  notificationLog: 'सूचना लॉग',
  hospitalDirectory: 'भारत अस्पताल ब्लड बैंक निर्देशिका',
  addHospital: 'अस्पताल जोड़ें',
  becomeDonorTitle: 'रक्तदाता पंजीकरण और पात्रता',
  bloodGroupsTitle: 'सभी 25 ब्लड ग्रुप',
};

const BN: Dictionary = {
  brandName: 'ব্লাড ডোনার ফাইন্ডার',
  navFind: 'রক্ত খুঁজুন',
  navDonors: 'রক্তদাতা',
  navGroups: 'ব্লাড গ্রুপ',
  navHospitals: 'হাসপাতাল',
  navLab3d: '3D ল্যাব',
  sosButton: 'জরুরি SOS',
  voiceButton: 'ভয়েস',
  listening: 'শুনছে',
  signIn: 'সাইন ইন',
  signOut: 'সাইন আউট',
  languageLabel: 'ভাষা',
  kpiRegisteredDonors: 'নিবন্ধিত রক্তদাতা',
  kpiEligibleNow: 'এখনই দানযোগ্য',
  kpiIndiaDistricts: 'ভারতের জেলা',
  kpiOpenAlerts: 'সক্রিয় জরুরি অনুরোধ',
  actionBroadcastSos: 'জরুরি SOS পাঠান',
  actionNearbyHospitals: 'কাছের হাসপাতাল',
  actionRegisterDonor: 'রক্তদাতা হন',
  actionHospitalDesk: 'হাসপাতাল ডেস্ক',
  mainBloodTypes: 'প্রধান ব্লাড গ্রুপ (ABO + Rh)',
  rareBloodTypes: 'বিরল ব্লাড গ্রুপ (17)',
  safeDonors: 'নিরাপদ দাতা',
  filterCityPlaceholder: 'শহর দিয়ে খুঁজুন (যেমন কলকাতা, দিল্লি)',
  availableNowOnly: 'শুধুমাত্র এখন উপলব্ধ',
  requestFromHospital: 'হাসপাতাল থেকে অনুরোধ',
  hideHospitalRequest: 'অনুরোধ লুকান',
  call: 'কল করুন',
  whatsapp: 'হোয়াটসঅ্যাপ',
  exactMatch: 'সঠিক মিল',
  compatibleDonor: 'সামঞ্জস্যপূর্ণ দাতা',
  availableNow: 'এখন উপলব্ধ',
  resetFilters: 'ফিল্টার রিসেট',
  assistantTitle: 'ক্লিনিক্যাল ও ভয়েস সহায়ক',
  assistantChatTab: 'চ্যাট ও সার্চ',
  assistantVoiceTab: 'ভয়েস (লাইভ)',
  assistantVoiceSelector: 'সহায়কের কণ্ঠস্বর',
  assistantStartVoice: 'ভয়েস কথোপকথন শুরু করুন',
  assistantEndVoice: 'শেষ করুন',
  assistantMuteMic: 'মাইক মিউট',
  assistantUnmuteMic: 'মাইক চালু',
  assistantPlaceholder: 'রক্তের মিল বা যোগ্যতা সম্পর্কে জিজ্ঞাসা করুন…',
  aiVoiceButton: 'AI ও ভয়েস',
  hospitalsTitle: 'হাসপাতাল ও ব্লাড ব্যাংক',
  createBloodRequest: 'রক্তের অনুরোধ তৈরি করুন',
  bloodRequests: 'রক্তের অনুরোধ',
  notificationLog: 'বিজ্ঞপ্তি লগ',
  hospitalDirectory: 'ভারতীয় হাসপাতাল ব্লাড ব্যাংক তালিকা',
  addHospital: 'হাসপাতাল যোগ করুন',
  becomeDonorTitle: 'রক্তদাতা নিবন্ধন ও যোগ্যতা',
  bloodGroupsTitle: 'সব ২৫টি ব্লাড গ্রুপ',
};

const TE: Dictionary = {
  brandName: 'బ్లడ్ డోనర్ ఫైండర్',
  navFind: 'రక్తం వెతకండి',
  navDonors: 'దాతలు',
  navGroups: 'బ్లడ్ గ్రూపులు',
  navHospitals: 'ఆసుపత్రులు',
  navLab3d: '3D ల్యాబ్',
  sosButton: 'అత్యవసర SOS',
  voiceButton: 'వాయిస్',
  listening: 'వింటోంది',
  signIn: 'సైన్ ఇన్',
  signOut: 'సైన్ అవుట్',
  languageLabel: 'భాష',
  kpiRegisteredDonors: 'నమోదైన దాతలు',
  kpiEligibleNow: 'ఇప్పుడు అర్హులు',
  kpiIndiaDistricts: 'భారత జిల్లాలు',
  kpiOpenAlerts: 'క్రియాశీల అలర్ట్‌లు',
  actionBroadcastSos: 'అత్యవసర SOS పంపండి',
  actionNearbyHospitals: 'సమీప ఆసుపత్రులు',
  actionRegisterDonor: 'దాతగా నమోదు',
  actionHospitalDesk: 'ఆసుపత్రి డెస్క్',
  mainBloodTypes: 'ప్రధాన రక్త వర్గాలు (ABO + Rh)',
  rareBloodTypes: 'అరుదైన రక్త వర్గాలు (17)',
  safeDonors: 'సురక్షిత దాతలు',
  filterCityPlaceholder: 'నగరం ద్వారా ఫిల్టర్ (ఉదా. హైదరాబాద్)',
  availableNowOnly: 'ఇప్పుడు అందుబాటులో ఉన్నవారు',
  requestFromHospital: 'ఆసుపత్రి అభ్యర్థన',
  hideHospitalRequest: 'అభ్యర్థన దాచండి',
  call: 'కాల్',
  whatsapp: 'వాట్సాప్',
  exactMatch: 'ఖచ్చితమైన సరిపోలిక',
  compatibleDonor: 'అనుకూల దాత',
  availableNow: 'ఇప్పుడు అందుబాటులో',
  resetFilters: 'ఫిల్టర్లు రీసెట్',
  assistantTitle: 'క్లినికల్ & వాయిస్ సహాయకుడు',
  assistantChatTab: 'చాట్ & సెర్చ్',
  assistantVoiceTab: 'వాయిస్ (లైవ్)',
  assistantVoiceSelector: 'సహాయకుని స్వరం',
  assistantStartVoice: 'వాయిస్ సంభాషణ ప్రారంభించండి',
  assistantEndVoice: 'ముగించు',
  assistantMuteMic: 'మైక్ మ్యూట్',
  assistantUnmuteMic: 'మైక్ ఆన్',
  assistantPlaceholder: 'రక్త గ్రూప్ అనుకూలత లేదా అర్హత అడగండి…',
  aiVoiceButton: 'AI & వాయిస్',
  hospitalsTitle: 'ఆసుపత్రులు & రక్త నిధి',
  createBloodRequest: 'రక్త అభ్యర్థన సృష్టించండి',
  bloodRequests: 'రక్త అభ్యర్థనలు',
  notificationLog: 'నోటిఫికేషన్ లాగ్',
  hospitalDirectory: 'భారత ఆసుపత్రి బ్లడ్ బ్యాంక్ డైరెక్టరీ',
  addHospital: 'ఆసుపత్రిని జోడించండి',
  becomeDonorTitle: 'దాత నమోదు & అర్హత',
  bloodGroupsTitle: 'మొత్తం 25 రక్త వర్గాలు',
};

const MR: Dictionary = {
  brandName: 'ब्लड डोनर फाइंडर',
  navFind: 'रक्त शोधा',
  navDonors: 'रक्तदाते',
  navGroups: 'रक्तगट',
  navHospitals: 'रुग्णालये',
  navLab3d: '3D लॅब',
  sosButton: 'तातडीचे SOS',
  voiceButton: 'व्हॉइस',
  listening: 'ऐकत आहे',
  signIn: 'साइन इन',
  signOut: 'साइन आउट',
  languageLabel: 'भाषा',
  kpiRegisteredDonors: 'नोंदणीकृत रक्तदाते',
  kpiEligibleNow: 'आत्ता पात्र',
  kpiIndiaDistricts: 'भारतातील जिल्हे',
  kpiOpenAlerts: 'सक्रिय अलर्ट्स',
  actionBroadcastSos: 'तातडीचे SOS प्रसारित करा',
  actionNearbyHospitals: 'जवळची रुग्णालये',
  actionRegisterDonor: 'रक्तदाता व्हा',
  actionHospitalDesk: 'रुग्णालय डेस्क',
  mainBloodTypes: 'मुख्य रक्तगट (ABO + Rh)',
  rareBloodTypes: 'दुर्मिळ रक्तगट (17)',
  safeDonors: 'सुरक्षित रक्तदाते',
  filterCityPlaceholder: 'शहरानुसार शोधा (उदा. मुंबई, पुणे)',
  availableNowOnly: 'फक्त आत्ता उपलब्ध',
  requestFromHospital: 'रुग्णालयाकडून विनंती',
  hideHospitalRequest: 'विनंती लपवा',
  call: 'कॉल करा',
  whatsapp: 'व्हॉट्सॲप',
  exactMatch: 'अचूक जुळणी',
  compatibleDonor: 'सुसंगत रक्तदाता',
  availableNow: 'आत्ता उपलब्ध',
  resetFilters: 'फिल्टर रीसेट करा',
  assistantTitle: 'क्लिनिकल व व्हॉइस सहाय्यक',
  assistantChatTab: 'चॅट व शोध',
  assistantVoiceTab: 'व्हॉइस (लाइव्ह)',
  assistantVoiceSelector: 'सहाय्यकाचा आवाज',
  assistantStartVoice: 'व्हॉइस संवाद सुरू करा',
  assistantEndVoice: 'थांबवा',
  assistantMuteMic: 'माइक म्यूट',
  assistantUnmuteMic: 'माइक सुरू करा',
  assistantPlaceholder: 'रक्तगट सुसंगतता किंवा पात्रतेबद्दल विचारा…',
  aiVoiceButton: 'AI व व्हॉइस',
  hospitalsTitle: 'रुग्णालये व रक्त डिस्पॅच',
  createBloodRequest: 'रक्त विनंती तयार करा',
  bloodRequests: 'रक्त विनंत्या',
  notificationLog: 'सूचना लॉग',
  hospitalDirectory: 'भारत रुग्णालय रक्तपेढी निर्देशिका',
  addHospital: 'रुग्णालय जोडा',
  becomeDonorTitle: 'रक्तदाता नोंदणी व पात्रता',
  bloodGroupsTitle: 'सर्व २५ रक्तगट',
};

const TA: Dictionary = {
  brandName: 'இரத்த தானம் தேடல்',
  navFind: 'இரத்தம் தேடு',
  navDonors: 'தானம் செய்வோர்',
  navGroups: 'இரத்த வகைகள்',
  navHospitals: 'மருத்துவமனைகள்',
  navLab3d: '3D ஆய்வகம்',
  sosButton: 'அவசர SOS',
  voiceButton: 'குரல்',
  listening: 'கேட்கிறது',
  signIn: 'உள்நுழை',
  signOut: 'வெளியேறு',
  languageLabel: 'மொழி',
  kpiRegisteredDonors: 'பதிவு செய்த தானம் செய்வோர்',
  kpiEligibleNow: 'இப்போது தகுதியானவர்',
  kpiIndiaDistricts: 'இந்திய மாவட்டங்கள்',
  kpiOpenAlerts: 'செயலில் உள்ள எச்சரிக்கைகள்',
  actionBroadcastSos: 'அவசர SOS அறிவிப்பு',
  actionNearbyHospitals: 'அருகிலுள்ள மருத்துவமனைகள்',
  actionRegisterDonor: 'தானம் செய்பவராக பதிவு',
  actionHospitalDesk: 'மருத்துவமனை மையம்',
  mainBloodTypes: 'முக்கிய இரத்த வகைகள் (ABO + Rh)',
  rareBloodTypes: 'அரிய இரத்த வகைகள் (17)',
  safeDonors: 'பாதுகாப்பான தானம் செய்வோர்',
  filterCityPlaceholder: 'நகரத்தைத் தேடுங்கள் (எ.கா. சென்னை)',
  availableNowOnly: 'இப்போது கிடைப்பவர் மட்டும்',
  requestFromHospital: 'மருத்துவமனை கோரிக்கை',
  hideHospitalRequest: 'கோரிக்கையை மறை',
  call: 'அழை',
  whatsapp: 'வாட்ஸ்அப்',
  exactMatch: 'துல்லிய பொருத்தம்',
  compatibleDonor: 'பொருத்தமான தானம் செய்பவர்',
  availableNow: 'இப்போது கிடைக்கும்',
  resetFilters: 'வடிகட்டியை மீட்டமை',
  assistantTitle: 'மருத்துவ மற்றும் குரல் உதவியாளர்',
  assistantChatTab: 'உரையாடல் & தேடல்',
  assistantVoiceTab: 'குரல் (நேரலை)',
  assistantVoiceSelector: 'உதவியாளர் குரல்',
  assistantStartVoice: 'குரல் உரையாடலைத் தொடங்கு',
  assistantEndVoice: 'முடி',
  assistantMuteMic: 'மைக் முடக்கு',
  assistantUnmuteMic: 'மைக் இயக்கு',
  assistantPlaceholder: 'இரத்த வகை பொருத்தம் அல்லது தகுதியைக் கேளுங்கள்…',
  aiVoiceButton: 'AI & குரல்',
  hospitalsTitle: 'மருத்துவமனைகள் & இரத்த வங்கி',
  createBloodRequest: 'இரத்த கோரிக்கை உருவாக்கு',
  bloodRequests: 'இரத்த கோரிக்கைகள்',
  notificationLog: 'அறிவிப்பு பதிவு',
  hospitalDirectory: 'இந்திய மருத்துவமனை இரத்த வங்கி பட்டியல்',
  addHospital: 'மருத்துவமனை சேர்',
  becomeDonorTitle: 'தானம் செய்பவர் பதிவு & தகுதி',
  bloodGroupsTitle: 'அனைத்து 25 இரத்த வகைகள்',
};

const GU: Dictionary = {
  brandName: 'બ્લડ ડોનર ફાઇન્ડર',
  navFind: 'રક્ત શોધો',
  navDonors: 'રક્તદાતા',
  navGroups: 'બ્લડ ગ્રુપ',
  navHospitals: 'હોસ્પિટલો',
  navLab3d: '3D લેબ',
  sosButton: 'કટોકટી SOS',
  voiceButton: 'વોઇસ',
  listening: 'સાંભળે છે',
  signIn: 'સાઇન ઇન',
  signOut: 'સાઇન આઉટ',
  languageLabel: 'ભાષા',
  kpiRegisteredDonors: 'નોંધાયેલ દાતાઓ',
  kpiEligibleNow: 'હમણાં પાત્ર',
  kpiIndiaDistricts: 'ભારતના જિલ્લાઓ',
  kpiOpenAlerts: 'સક્રિય એલર્ટ્સ',
  actionBroadcastSos: 'કટોકટી SOS મોકલો',
  actionNearbyHospitals: 'નજીકની હોસ્પિટલો',
  actionRegisterDonor: 'રક્તદાતા બનો',
  actionHospitalDesk: 'હોસ્પિટલ ડેસ્ક',
  mainBloodTypes: 'મુખ્ય બ્લડ ગ્રુપ (ABO + Rh)',
  rareBloodTypes: 'દુર્લભ બ્લડ ગ્રુપ (17)',
  safeDonors: 'સુરક્ષિત દાતાઓ',
  filterCityPlaceholder: 'શહેર દ્વારા શોધો (દા.ત. અમદાવાદ)',
  availableNowOnly: 'માત્ર હમણાં ઉપલબ્ધ',
  requestFromHospital: 'હોસ્પિટલ વિનંતી',
  hideHospitalRequest: 'વિનંતી છુપાવો',
  call: 'કોલ કરો',
  whatsapp: 'વોટ્સએપ',
  exactMatch: 'ચોક્કસ મેચ',
  compatibleDonor: 'સુસંગત દાતા',
  availableNow: 'હમણાં ઉપલબ્ધ',
  resetFilters: 'ફિલ્ટર રીસેટ',
  assistantTitle: 'ક્લિનિકલ અને વોઇસ સહાયક',
  assistantChatTab: 'ચેટ અને શોધ',
  assistantVoiceTab: 'વોઇસ (લાઇવ)',
  assistantVoiceSelector: 'સહાયકનો અવાજ',
  assistantStartVoice: 'વોઇસ વાતચીત શરૂ કરો',
  assistantEndVoice: 'બંધ કરો',
  assistantMuteMic: 'માઇક મ્યૂટ',
  assistantUnmuteMic: 'માઇક ચાલુ',
  assistantPlaceholder: 'બ્લડ ગ્રુપ સુસંગતતા અથવા પાત્રતા પૂછો…',
  aiVoiceButton: 'AI અને વોઇસ',
  hospitalsTitle: 'હોસ્પિટલો અને બ્લડ બેંક',
  createBloodRequest: 'રક્ત વિનંતી બનાવો',
  bloodRequests: 'રક્ત વિનંતીઓ',
  notificationLog: 'નોટિફિકેશન લોગ',
  hospitalDirectory: 'ભારત હોસ્પિટલ બ્લડ બેંક ડિરેક્ટરી',
  addHospital: 'હોસ્પિટલ ઉમેરો',
  becomeDonorTitle: 'રક્તદાતા નોંધણી અને પાત્રતા',
  bloodGroupsTitle: 'તમામ ૨૫ બ્લડ ગ્રુપ',
};

const KN: Dictionary = {
  brandName: 'ಬ್ಲಡ್ ಡೋನರ್ ಫೈಂಡರ್',
  navFind: 'ರಕ್ತ ಹುಡುಕಿ',
  navDonors: 'ದಾನಿಗಳು',
  navGroups: 'ರಕ್ತದ ಗುಂಪುಗಳು',
  navHospitals: 'ಆಸ್ಪತ್ರೆಗಳು',
  navLab3d: '3D ಲ್ಯಾಬ್',
  sosButton: 'ತುರ್ತು SOS',
  voiceButton: 'ಧ್ವನಿ',
  listening: 'ಕೇಳುತ್ತಿದೆ',
  signIn: 'ಸೈನ್ ಇನ್',
  signOut: 'ಸೈನ್ ಔಟ್',
  languageLabel: 'ಭಾಷೆ',
  kpiRegisteredDonors: 'ನೋಂದಾಯಿತ ದಾನಿಗಳು',
  kpiEligibleNow: 'ಈಗ ಅರ್ಹರು',
  kpiIndiaDistricts: 'ಭಾರತದ ಜಿಲ್ಲೆಗಳು',
  kpiOpenAlerts: 'ಸಕ್ರಿಯ ತುರ್ತು ಎಚ್ಚರಿಕೆಗಳು',
  actionBroadcastSos: 'ತುರ್ತು SOS ಕಳುಹಿಸಿ',
  actionNearbyHospitals: 'ಹತ್ತಿರದ ಆಸ್ಪತ್ರೆಗಳು',
  actionRegisterDonor: 'ರಕ್ತದಾನಿಯಾಗಿ',
  actionHospitalDesk: 'ಆಸ್ಪತ್ರೆ ಡೆಸ್ಕ್',
  mainBloodTypes: 'ಮುಖ್ಯ ರಕ್ತದ ಗುಂಪುಗಳು (ABO + Rh)',
  rareBloodTypes: 'ಅಪರೂಪದ ರಕ್ತದ ಗುಂಪುಗಳು (17)',
  safeDonors: 'ಸುರಕ್ಷಿತ ದಾನಿಗಳು',
  filterCityPlaceholder: 'ನಗರದಿಂದ ಹುಡುಕಿ (ಉದಾ. ಬೆಂಗಳೂರು)',
  availableNowOnly: 'ಈಗ ಲಭ್ಯವಿರುವವರು ಮಾತ್ರ',
  requestFromHospital: 'ಆಸ್ಪತ್ರೆ ವಿನಂತಿ',
  hideHospitalRequest: 'ವಿನಂತಿ ಮರೆಮಾಡಿ',
  call: 'ಕರೆ ಮಾಡಿ',
  whatsapp: 'ವಾಟ್ಸಾಪ್',
  exactMatch: 'ನಿಖರ ಹೊಂದಾಣಿಕೆ',
  compatibleDonor: 'ಹೊಂದಾಣಿಕೆಯ ದಾನಿ',
  availableNow: 'ಈಗ ಲಭ್ಯ',
  resetFilters: 'ಫಿಲ್ಟರ್ ಮರುಹೊಂದಿಸಿ',
  assistantTitle: 'ಕ್ಲಿನಿಕಲ್ ಮತ್ತು ಧ್ವನಿ ಸಹಾಯಕ',
  assistantChatTab: 'ಚಾಟ್ ಮತ್ತು ಹುಡುಕಾಟ',
  assistantVoiceTab: 'ಧ್ವನಿ (ಲೈವ್)',
  assistantVoiceSelector: 'ಸಹಾಯಕರ ಧ್ವನಿ',
  assistantStartVoice: 'ಧ್ವನಿ ಸಂಭಾಷಣೆ ಪ್ರಾರಂಭಿಸಿ',
  assistantEndVoice: 'ಮುಕ್ತಾಯ',
  assistantMuteMic: 'ಮೈಕ್ ಮ್ಯೂಟ್',
  assistantUnmuteMic: 'ಮೈಕ್ ಆನ್',
  assistantPlaceholder: 'ರಕ್ತದ ಗುಂಪು ಹೊಂದಾಣಿಕೆ ಅಥವಾ ಅರ್ಹತೆ ಕೇಳಿ…',
  aiVoiceButton: 'AI ಮತ್ತು ಧ್ವನಿ',
  hospitalsTitle: 'ಆಸ್ಪತ್ರೆಗಳು ಮತ್ತು ರಕ್ತನಿಧಿ',
  createBloodRequest: 'ರಕ್ತದ ವಿನಂತಿ ರಚಿಸಿ',
  bloodRequests: 'ರಕ್ತದ ವಿನಂತಿಗಳು',
  notificationLog: 'ಅಧಿಸೂಚನೆ ದಾಖಲೆ',
  hospitalDirectory: 'ಭಾರತ ಆಸ್ಪತ್ರೆ ಬ್ಲಡ್ ಬ್ಯಾಂಕ್ ಪಟ್ಟಿ',
  addHospital: 'ಆಸ್ಪತ್ರೆ ಸೇರಿಸಿ',
  becomeDonorTitle: 'ದಾನಿ ನೋಂದಣಿ ಮತ್ತು ಅರ್ಹತೆ',
  bloodGroupsTitle: 'ಎಲ್ಲಾ 25 ರಕ್ತದ ಗುಂಪುಗಳು',
};

export const TRANSLATIONS: Record<LanguageCode, Dictionary> = {
  en: EN,
  hi: HI,
  bn: BN,
  te: TE,
  mr: MR,
  ta: TA,
  gu: GU,
  kn: KN,
};

export function getLanguageDefinition(code: LanguageCode): LanguageDefinition {
  return SUPPORTED_LANGUAGES.find((l) => l.code === code) ?? SUPPORTED_LANGUAGES[0];
}

export function isValidLanguageCode(value: string | null | undefined): value is LanguageCode {
  return SUPPORTED_LANGUAGES.some((l) => l.code === value);
}

export function translate(lang: LanguageCode, key: TranslationKey): string {
  return TRANSLATIONS[lang]?.[key] ?? EN[key];
}
