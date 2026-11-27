import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Sparkles,
  Send,
  Loader2,
  Bot,
  User,
  RefreshCw,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Languages,
  Radio,
  X,
  Square,
  Globe,
  Check,
  ChevronDown,
  Wand2,
  AudioLines,
} from 'lucide-react';
import { WeatherData, UserProfile, ChatMessage } from '../types/weather';
import {
  sendChatMessage,
  transcribeSpeechAudio,
  synthesizeSpeechAudio,
  translateChatMessage,
} from '../services/weatherApi';

export interface VoiceLanguage {
  code: string;
  sttCode: string;
  ttsCode: string;
  name: string;
  nativeName: string;
  region: string;
  script: string;
  welcomeGreeting: string;
  samplePrompts: { label: string; prompt: string }[];
}

export const SUPPORTED_LANGUAGES: VoiceLanguage[] = [
  {
    code: 'en-IN',
    sttCode: 'en-IN',
    ttsCode: 'en-IN',
    name: 'English (India)',
    nativeName: 'English',
    region: 'Pan-India & Global',
    script: 'Latin',
    welcomeGreeting:
      'Hello! Namaste! Ask me about today’s weather impact, commute rain, cycling, or crop conditions by voice or text.',
    samplePrompts: [
      { label: 'Cycling tomorrow morning?', prompt: 'Should I go cycling tomorrow morning given the wind and humidity?' },
      { label: 'Rain during evening commute?', prompt: 'Will it rain when I leave work or college this evening?' },
      { label: 'What to wear today?', prompt: 'What should I wear today based on current and evening conditions?' },
      { label: 'Why does it feel hotter?', prompt: 'Why does it feel hotter today than the actual thermometer temperature?' },
      { label: 'Outdoor workout & AQI', prompt: 'Is it safe to run outside today considering UV, heat, and air quality?' },
    ],
  },
  {
    code: 'hi-IN',
    sttCode: 'hi-IN',
    ttsCode: 'hi-IN',
    name: 'Hindi',
    nativeName: 'हिन्दी',
    region: 'North & Central India',
    script: 'Devanagari',
    welcomeGreeting:
      'नमस्ते! मैं WeatherGPT हूँ। आप मुझसे बोलकर या लिखकर हिन्दी में मौसम, बारिश, यात्रा, खेती या कपड़ों की सलाह पूछ सकते हैं।',
    samplePrompts: [
      { label: 'क्या कल सुबह साइकिल चलाऊं?', prompt: 'क्या कल सुबह साइकिल चलाना ठीक रहेगा? हवा और नमी कैसी रहेगी?' },
      { label: 'शाम को बारिश होगी क्या?', prompt: 'क्या आज शाम को ऑफिस या कॉलेज से घर लौटते समय बारिश होने की संभावना है?' },
      { label: 'आज क्या पहनना सही रहेगा?', prompt: 'आज के मौसम और तापमान के हिसाब से मुझे कैसे कपड़े पहनने चाहिए?' },
      { label: 'आज इतनी उमस क्यों है?', prompt: 'आज असली तापमान से ज्यादा गर्मी और उमस क्यों महसूस हो रही है?' },
      { label: 'बाहर दौड़ना सुरक्षित है?', prompt: 'क्या आज धूप और वायु गुणवत्ता (AQI) को देखते हुए बाहर दौड़ना सुरक्षित है?' },
    ],
  },
  {
    code: 'en-IN-hinglish',
    sttCode: 'hi-IN',
    ttsCode: 'hi-IN',
    name: 'Hinglish',
    nativeName: 'Hinglish (हिंदी+EN)',
    region: 'Conversational India',
    script: 'Latin / Hinglish',
    welcomeGreeting:
      'Namaste! Aap mujhse Hinglish mein bolkar ya type karke aaj ke mausam, baarish, commute ya outdoor plans ke baare mein pooch sakte hain.',
    samplePrompts: [
      { label: 'Kal subah cycling karein?', prompt: 'Kal subah cycling ke liye mausam aur wind speed kaisi rahegi?' },
      { label: 'Shaam ko baarish hogi kya?', prompt: 'Aaj shaam ko ghar wapas aate waqt baarish hone ka chance hai kya?' },
      { label: 'Aaj kya pehnna chahiye?', prompt: 'Aaj ke temperature aur humidity ke hisaab se kya pehnna best rahega?' },
      { label: 'Itni garmi kyun lag rahi hai?', prompt: 'Aaj actual temperature se zyada garmi aur jalan kyun feel ho rahi hai?' },
    ],
  },
  {
    code: 'bn-IN',
    sttCode: 'bn-IN',
    ttsCode: 'bn-IN',
    name: 'Bengali',
    nativeName: 'বাংলা',
    region: 'West Bengal & Tripura',
    script: 'Bengali',
    welcomeGreeting:
      'নমস্কার! আপনি বাংলায় কথা বলে বা লিখে আজকের আবহাওয়া, বৃষ্টির সম্ভাবনা এবং বাইরে যাওয়ার পরিকল্পনা সম্পর্কে জানতে পারেন।',
    samplePrompts: [
      { label: 'কাল সকালে সাইকেল চালানো যাবে?', prompt: 'কাল সকালে বাতাসের গতি ও আর্দ্রতা দেখে কি সাইকেল চালানো ঠিক হবে?' },
      { label: 'বাড়ি ফেরার সময় বৃষ্টি হবে?', prompt: 'আজ সন্ধ্যায় অফিস বা কলেজ ছুটির সময় কি বৃষ্টি হওয়ার সম্ভাবনা আছে?' },
      { label: 'আজ কী পোশাক পরা উচিত?', prompt: 'আজকের তাপমাত্রা ও আবহাওয়ায় কী ধরনের পোশাক পরা আরামদায়ক হবে?' },
      { label: 'এত গরম লাগছে কেন?', prompt: 'আজ আসল তাপমাত্রার চেয়ে বেশি গরম ও অস্বস্তি কেন অনুভূত হচ্ছে?' },
    ],
  },
  {
    code: 'mr-IN',
    sttCode: 'mr-IN',
    ttsCode: 'mr-IN',
    name: 'Marathi',
    nativeName: 'मराठी',
    region: 'Maharashtra',
    script: 'Devanagari',
    welcomeGreeting:
      'नमस्कार! तुम्ही मराठीत बोलून किंवा टाईप करून आजचे हवामान, पावसाची शक्यता, प्रवास किंवा शेतीविषयक सल्ला विचारू शकता.',
    samplePrompts: [
      { label: 'उद्या सकाळी सायकलिंग करू का?', prompt: 'उद्या सकाळी वारा आणि आर्द्रता पाहता सायकलिंग करणे योग्य राहील का?' },
      { label: 'संध्याकाळी पाऊस पडेल का?', prompt: 'आज संध्याकाळी ऑफिसमधून घरी परतताना पाऊस पडण्याची शक्यता आहे का?' },
      { label: 'आज कोणते कपडे घालावेत?', prompt: 'आजच्या तापमानानुसार आणि उकाड्यानुसार कोणते कपडे घालणे सोयीचे ठरेल?' },
      { label: 'शेतीसाठी हवामान कसे आहे?', prompt: 'पुढील काही दिवसांत पिकांसाठी पाणी आणि फवारणीचे नियोजन कसे करावे?' },
    ],
  },
  {
    code: 'te-IN',
    sttCode: 'te-IN',
    ttsCode: 'te-IN',
    name: 'Telugu',
    nativeName: 'తెలుగు',
    region: 'Telangana & Andhra Pradesh',
    script: 'Telugu',
    welcomeGreeting:
      'నమస్కారం! మీరు తెలుగులో మాట్లాడి లేదా టైప్ చేసి ఈరోజు వాతావరణం, వర్ష సూచన మరియు ప్రయాణ సలహాలను అడగవచ్చు.',
    samplePrompts: [
      { label: 'రేపు ఉదయం సైక్లింగ్ చేయవచ్చా?', prompt: 'రేపు ఉదయం గాలి వేగం మరియు తేమ దృష్ట్యా సైక్లింగ్ చేయడం మంచిదేనా?' },
      { label: 'సాయంత్రం వర్షం పడుతుందా?', prompt: 'ఈరోజు సాయంత్రం ఆఫీసు లేదా కాలేజీ నుండి తిరిగి వచ్చేటప్పుడు వర్షం పడే అవకాశం ఉందా?' },
      { label: 'ఈరోజు ఎలాంటి దుస్తులు ధరించాలి?', prompt: 'ఈరోజు ఉన్న ఉష్ణోగ్రత మరియు తేమకు ఎలాంటి దుస్తులు ధరిస్తే సౌకర్యంగా ఉంటుంది?' },
      { label: 'ఎండ తీవ్రత ఎలా ఉంది?', prompt: 'ఈరోజు బయట వ్యాయామం చేయడానికి ఎండ మరియు గాలి నాణ్యత సురక్షితంగా ఉన్నాయా?' },
    ],
  },
  {
    code: 'ta-IN',
    sttCode: 'ta-IN',
    ttsCode: 'ta-IN',
    name: 'Tamil',
    nativeName: 'தமிழ்',
    region: 'Tamil Nadu & Puducherry',
    script: 'Tamil',
    welcomeGreeting:
      'வணக்கம்! நீங்கள் தமிழில் பேசியோ அல்லது தட்டச்சு செய்தோ இன்றைய வானிலை, மழை வாய்ப்பு மற்றும் பயண ஆலோசனைகளைக் கேட்கலாம்.',
    samplePrompts: [
      { label: 'நாளை காலை சைக்கிள் ஓட்டலாமா?', prompt: 'நாளை காலை காற்று மற்றும் ஈரப்பதத்தை கருத்தில் கொண்டு சைக்கிள் ஓட்டச் செல்லலாமா?' },
      { label: 'மாலை மழை பெய்யுமா?', prompt: 'இன்று மாலை அலுவலகம் அல்லது கல்லூரியில் இருந்து வீடு திரும்பும் போது மழை பெய்ய வாய்ப்புள்ளதா?' },
      { label: 'இன்று என்ன உடை அணியலாம்?', prompt: 'இன்றைய வெப்பநிலை மற்றும் வானிலைக்கு ஏற்ப எந்த மாதிரியான உடை அணிவது சிறந்தது?' },
      { label: 'ஏன் வெப்பம் அதிகமாக உள்ளது?', prompt: 'இன்று உண்மையான வெப்பநிலையை விட ஏன் அதிக புழுக்கமாக உணரப்படுகிறது?' },
    ],
  },
  {
    code: 'gu-IN',
    sttCode: 'gu-IN',
    ttsCode: 'gu-IN',
    name: 'Gujarati',
    nativeName: 'ગુજરાતી',
    region: 'Gujarat',
    script: 'Gujarati',
    welcomeGreeting:
      'નમસ્તે! તમે ગુજરાતીમાં બોલીને કે લખીને આજના હવામાન, વરસાદની શક્યતા અને બહાર જવાના આયોજન વિશે પૂછી શકો છો.',
    samplePrompts: [
      { label: 'કાલે સવારે સાયકલિંગ કરાય?', prompt: 'કાલે સવારે પવનની ગતિ અને ભેજ જોતાં સાયકલ ચલાવવા જવું યોગ્ય રહેશે?' },
      { label: 'સાંજે વરસાદ પડશે?', prompt: 'આજે સાંજે ઓફિસેથી ઘરે પાછા ફરતી વખતે વરસાદની શક્યતા છે?' },
      { label: 'આજે કેવા કપડાં પહેરવા?', prompt: 'આજના તાપમાન અને ગરમી પ્રમાણે કેવા કપડાં પહેરવા અનુકૂળ રહેશે?' },
      { label: 'ખેતી માટે હવામાન કેવું છે?', prompt: 'આગામી દિવસોમાં પાકને પિયત આપવા માટે હવામાન કેવું રહેશે?' },
    ],
  },
  {
    code: 'kn-IN',
    sttCode: 'kn-IN',
    ttsCode: 'kn-IN',
    name: 'Kannada',
    nativeName: 'ಕನ್ನಡ',
    region: 'Karnataka',
    script: 'Kannada',
    welcomeGreeting:
      'ನಮಸ್ಕಾರ! ನೀವು ಕನ್ನಡದಲ್ಲಿ ಮಾತನಾಡುವ ಮೂಲಕ ಅಥವಾ ಟೈಪ್ ಮಾಡುವ ಮೂಲಕ ಇಂದಿನ ಹವಾಮಾನ, ಮಳೆ ಸಾಧ್ಯತೆ ಮತ್ತು ಪ್ರಯಾಣದ ಸಲಹೆಗಳನ್ನು ಕೇಳಬಹುದು.',
    samplePrompts: [
      { label: 'ನಾಳೆ ಬೆಳಿಗ್ಗೆ ಸೈಕ್ಲಿಂಗ್ ಸೂಕ್ತವೇ?', prompt: 'ನಾಳೆ ಬೆಳಿಗ್ಗೆ ಗಾಳಿ ಮತ್ತು ತೇವಾಂಶವನ್ನು ಗಮನಿಸಿದರೆ ಸೈಕ್ಲಿಂಗ್ ಹೋಗುವುದು ಸೂಕ್ತವೇ?' },
      { label: 'ಸಂಜೆ ಮಳೆ ಬರುತ್ತದೆಯೇ?', prompt: 'ಇಂದು ಸಂಜೆ ಕೆಲಸದಿಂದ ಮನೆಗೆ ಹಿಂದಿರುಗುವಾಗ ಮಳೆ ಬರುವ ಸಾಧ್ಯತೆ ಇದೆಯೇ?' },
      { label: 'ಇಂದು ಯಾವ ಬಟ್ಟೆ ಧರಿಸಬೇಕು?', prompt: 'ಇಂದಿನ ತಾಪಮಾನ ಮತ್ತು ಹವಾಮಾನಕ್ಕೆ ಅನುಗುಣವಾಗಿ ಯಾವ ರೀತಿಯ ಉಡುಪು ಸೂಕ್ತ?' },
      { label: 'ಹೊರಾಂಗಣ ವ್ಯಾಯಾಮ ಸುರಕ್ಷಿತವೇ?', prompt: 'ಇಂದು ಬಿಸಿಲು ಮತ್ತು ವಾಯು ಗುಣಮಟ್ಟವನ್ನು ನೋಡಿದರೆ ಹೊರಗೆ ಓಡುವುದು ಸುರಕ್ಷಿತವೇ?' },
    ],
  },
  {
    code: 'ml-IN',
    sttCode: 'ml-IN',
    ttsCode: 'ml-IN',
    name: 'Malayalam',
    nativeName: 'മലയാളം',
    region: 'Kerala',
    script: 'Malayalam',
    welcomeGreeting:
      'നമസ്കാരം! ഇന്നത്തെ കാലാവസ്ഥ, മഴ സാധ്യത, യാത്രാ വിവരങ്ങൾ എന്നിവയെക്കുറിച്ച് മലയാളത്തിൽ സംസാരിച്ചോ ടൈപ്പ് ചെയ്തോ ചോദിക്കാം.',
    samplePrompts: [
      { label: 'നാളെ രാവിലെ സൈക്ലിംഗ് നടത്താമോ?', prompt: 'നാളെ രാവിലത്തെ കാറ്റും ഈർപ്പവും പരിഗണിക്കുമ്പോൾ സൈക്ലിംഗിന് അനുയോജ്യമാണോ?' },
      { label: 'വൈകുന്നേരം മഴ പെയ്യുമോ?', prompt: 'ഇന്ന് വൈകുന്നേരം ഓഫീസിൽ നിന്ന് മടങ്ങുമ്പോൾ മഴ പെയ്യാൻ സാധ്യതയുണ്ടോ?' },
      { label: 'ഇന്ന് എന്ത് വസ്ത്രം ധരിക്കണം?', prompt: 'ഇന്നത്തെ താപനിലയ്ക്കും കാലാവസ്ഥയ്ക്കും അനുയോജ്യമായ വസ്ത്രം ഏതാണ്?' },
      { label: 'എന്തുകൊണ്ടാണ് ഇത്ര ചൂട്?', prompt: 'യഥാർത്ഥ താപനിലയേക്കാൾ കൂടുതൽ ചൂടും ഉഷ്ണവും ഇന്ന് അനുഭവപ്പെടുന്നത് എന്തുകൊണ്ടാണ്?' },
    ],
  },
  {
    code: 'pa-IN',
    sttCode: 'pa-IN',
    ttsCode: 'pa-IN',
    name: 'Punjabi',
    nativeName: 'ਪੰਜਾਬੀ',
    region: 'Punjab',
    script: 'Gurmukhi',
    welcomeGreeting:
      'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ! ਤੁਸੀਂ ਪੰਜਾਬੀ ਵਿੱਚ ਬੋਲ ਕੇ ਜਾਂ ਲਿਖ ਕੇ ਅੱਜ ਦੇ ਮੌਸਮ, ਮੀਂਹ ਦੀ ਸੰਭਾਵਨਾ ਅਤੇ ਖੇਤੀਬਾੜੀ ਸਲਾਹ ਬਾਰੇ ਪੁੱਛ ਸਕਦੇ ਹੋ।',
    samplePrompts: [
      { label: 'ਕੱਲ੍ਹ ਸਵੇਰੇ ਸਾਈਕਲ ਚਲਾਉਣਾ ਠੀਕ ਹੈ?', prompt: 'ਕੱਲ੍ਹ ਸਵੇਰੇ ਹਵਾ ਅਤੇ ਨਮੀ ਨੂੰ ਦੇਖਦੇ ਹੋਏ ਸਾਈਕਲ ਚਲਾਉਣਾ ਠੀਕ ਰਹੇਗਾ?' },
      { label: 'ਸ਼ਾਮ ਨੂੰ ਮੀਂਹ ਪਵੇਗਾ?', prompt: 'ਕੀ ਅੱਜ ਸ਼ਾਮ ਨੂੰ ਘਰ ਵਾਪਸ ਆਉਂਦੇ ਸਮੇਂ ਮੀਂਹ ਪੈਣ ਦੀ ਸੰਭਾਵਨਾ ਹੈ?' },
      { label: 'ਅੱਜ ਕਿਹੋ ਜਿਹੇ ਕੱਪੜੇ ਪਾਈਏ?', prompt: 'ਅੱਜ ਦੇ ਤਾਪਮਾਨ ਅਤੇ ਮੌਸਮ ਦੇ ਹਿਸਾਬ ਨਾਲ ਮੈਨੂੰ ਕਿਹੋ ਜਿਹੇ ਕੱਪੜੇ ਪਾਉਣੇ ਚਾਹੀਦੇ ਹਨ?' },
      { label: 'ਖੇਤੀ ਲਈ ਮੌਸਮ ਕਿਵੇਂ ਰਹੇਗਾ?', prompt: 'ਆਉਣ ਵਾਲੇ ਦਿਨਾਂ ਵਿੱਚ ਫਸਲਾਂ ਦੀ ਸਿੰਚਾਈ ਅਤੇ ਸਪਰੇਅ ਲਈ ਮੌਸਮ ਕਿਵੇਂ ਰਹੇਗਾ?' },
    ],
  },
  {
    code: 'or-IN',
    sttCode: 'or-IN',
    ttsCode: 'or-IN',
    name: 'Odia',
    nativeName: 'ଓଡ଼ିଆ',
    region: 'Odisha',
    script: 'Odia',
    welcomeGreeting:
      'ନମସ୍କାର! ଆପଣ ଓଡ଼ିଆରେ କହି କିମ୍ବା ଟାଇପ୍ କରି ଆଜିର ପାଣିପାଗ, ବର୍ଷା ସମ୍ଭାବନା ଏବଂ ଚାଷ ସମ୍ବନ୍ଧୀୟ ପରାମର୍ଶ ପଚାରିପାରିବେ।',
    samplePrompts: [
      { label: 'କାଲି ସକାଳେ ସାଇକେଲ୍ ଚଲାଇବା ଠିକ୍ ହେବ କି?', prompt: 'କାଲି ସକାଳର ପବନ ଏବଂ ଆର୍ଦ୍ରତା ଦେଖିଲେ ସାଇକେଲ୍ ଚଲାଇବା ଠିକ୍ ହେବ କି?' },
      { label: 'ସନ୍ଧ୍ୟାରେ ବର୍ଷା ହେବ କି?', prompt: 'ଆଜି ସନ୍ଧ୍ୟାରେ ଘରକୁ ଫେରିବା ସମୟରେ ବର୍ଷା ହେବାର ସମ୍ଭାବନା ଅଛି କି?' },
      { label: 'ଆଜି କିପରି ପୋଷାକ ପିନ୍ଧିବା ଉଚିତ୍?', prompt: 'ଆଜିର ତାପମାତ୍ରା ଓ ଗୁଳୁଗୁଳି ଅନୁସାରେ କିପରି ପୋଷାକ ପିନ୍ଧିବା ଭଲ ହେବ?' },
    ],
  },
  {
    code: 'as-IN',
    sttCode: 'as-IN',
    ttsCode: 'as-IN',
    name: 'Assamese',
    nativeName: 'অসমীয়া',
    region: 'Assam',
    script: 'Assamese',
    welcomeGreeting:
      'নমস্কাৰ! আপুনি অসমীয়াত কৈ বা টাইপ কৰি আজিৰ বতৰ, বৰষুণৰ সম্ভাৱনা আৰু বাহিৰলৈ যোৱাৰ পৰিকল্পনাৰ বিষয়ে সুধিব পাৰে।',
    samplePrompts: [
      { label: 'কাইলৈ ৰাতিপুৱা চাইকেল চলোৱাটো ঠিক হ’বনে?', prompt: 'কাইলৈ ৰাতিপুৱাৰ বতাহ আৰু আৰ্দ্ৰতা চাই চাইকেল চলোৱাটো উপযুক্ত হ’বনে?' },
      { label: 'গধূলি বৰষুণ দিব নেকি?', prompt: 'আজি গধূলি অফিচ বা কলেজৰ পৰা উভতি অহাৰ সময়ত বৰষুণ হোৱাৰ সম্ভাৱনা আছেনে?' },
      { label: 'আজি কেনেকুৱা কাপোৰ পিন্ধা উচিত?', prompt: 'আজিৰ উষ্ণতা আৰু বতৰৰ বাবে কেনেকুৱা কাপোৰ পিন্ধাটো আৰামদায়ক হ’ব?' },
    ],
  },
  {
    code: 'ur-IN',
    sttCode: 'ur-IN',
    ttsCode: 'ur-IN',
    name: 'Urdu',
    nativeName: 'اردو',
    region: 'Jammu & Kashmir, Telangana, UP',
    script: 'Perso-Arabic',
    welcomeGreeting:
      'آداب! آپ اردو میں بول کر یا ٹائپ کر کے آج کے موسم، بارش کے امکان اور سفری مشوروں کے بارے میں پوچھ سکتے ہیں۔',
    samplePrompts: [
      { label: 'کیا کل صبح سائیکل چلانا بہتر ہے؟', prompt: 'کل صبح ہوا اور نمی کو دیکھتے ہوئے کیا سائیکل چلانا مناسب رہے گا؟' },
      { label: 'کیا شام کو بارش ہوگی؟', prompt: 'کیا آج شام دفتر یا کالج سے واپسی کے وقت بارش کا امکان ہے؟' },
      { label: 'آج کیسا لباس پہننا چاہیے؟', prompt: 'آج کے درجہ حرارت اور موسم کے مطابق کیسے کپڑے پہننا بہتر رہے گا؟' },
    ],
  },
];

export interface VoicePersona {
  id: string;
  label: string;
  tone: string;
}

export const VOICE_PERSONAS: VoicePersona[] = [
  { id: 'Kore', label: 'Kore', tone: 'Warm & Articulate' },
  { id: 'Puck', label: 'Puck', tone: 'Energetic & Clear' },
  { id: 'Zephyr', label: 'Zephyr', tone: 'Calm &Conversational' },
  { id: 'Charon', label: 'Charon', tone: 'Deep & Authoritative' },
  { id: 'Fenrir', label: 'Fenrir', tone: 'Crisp & Direct' },
];

interface ChatAssistantProps {
  weatherData: WeatherData;
  userProfile: UserProfile;
  onOpenShouldIGo?: (act: string) => void;
}

export const ChatAssistant: React.FC<ChatAssistantProps> = ({
  weatherData,
  userProfile,
}) => {
  const [selectedLanguage, setSelectedLanguage] = useState<VoiceLanguage>(SUPPORTED_LANGUAGES[0]);
  const [isLangDropdownOpen, setIsLangDropdownOpen] = useState(false);
  const [selectedVoicePersona, setSelectedVoicePersona] = useState<VoicePersona>(VOICE_PERSONAS[0]);
  const [ttsEngine, setTtsEngine] = useState<'ai' | 'browser'>('ai');
  const [voiceInputMode, setVoiceInputMode] = useState<'auto-send' | 'dictate'>('auto-send');

  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'welcome',
      sender: 'assistant',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      text: `Hello! Namaste! I'm **WeatherGPT**, your multilingual AI voice & chat meteorologist for **${weatherData.location.name}** (${Math.round(weatherData.current.temperature)}°C, feels like ${Math.round(weatherData.current.apparentTemperature)}°C).\n\nSpeak or type in **Hindi (हिन्दी)**, **English**, **Hinglish**, **Bengali (বাংলা)**, **Tamil (தமிழ்)**, **Telugu (తెలుగు)**, **Marathi (मराठी)**, **Gujarati (ગુજરાતી)**, **Kannada (ಕನ್ನಡ)**, **Malayalam (മലയാളം)**, **Punjabi (ਪੰਜਾਬੀ)**, **Odia (ଓଡ଼ିଆ)**, **Assamese (অসমীয়া)**, or **Urdu (اردو)**!`,
    },
  ]);

  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [translatingMsgId, setTranslatingMsgId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const langDropdownRef = useRef<HTMLDivElement>(null);

  // Speech-to-Text (STT) State
  const [isListening, setIsListening] = useState(false);
  const [isTranscribingAudio, setIsTranscribingAudio] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [micLevel, setMicLevel] = useState<number>(0);
  const [speechError, setSpeechError] = useState<string | null>(null);

  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioContextRef = useRef<AudioContext | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const browserTranscriptCapturedRef = useRef<boolean>(false);
  const latestInterimRef = useRef<string>('');

  // Text-to-Speech (TTS) State
  const [currentlyPlayingId, setCurrentlyPlayingId] = useState<string | null>(null);
  const [synthesizingMsgId, setSynthesizingMsgId] = useState<string | null>(null);
  const [speechRate, setSpeechRate] = useState<number>(1.0);
  const [isMuted, setIsMuted] = useState(false);
  const [autoSpeakEnabled, setAutoSpeakEnabled] = useState(true);

  const synthRef = useRef<SpeechSynthesis | null>(
    typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null
  );
  const htmlAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsCacheRef = useRef<Map<string, string>>(new Map());

  // Interactive Fullscreen Voice Modal State
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);
  const [voiceModalStatus, setVoiceModalStatus] = useState<
    'idle' | 'listening' | 'transcribing' | 'thinking' | 'speaking'
  >('idle');
  const [continuousVoiceMode, setContinuousVoiceMode] = useState(true);

  // Auto-scroll chat area
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading, interimTranscript, isTranscribingAudio]);

  // Close language dropdown on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (langDropdownRef.current && !langDropdownRef.current.contains(e.target as Node)) {
        setIsLangDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Clean Markdown formatting for natural TTS pronunciation
  const cleanTextForSpeech = (rawText: string): string => {
    return rawText
      .replace(/\*\*(.*?)\*\*/g, '$1')
      .replace(/\*(.*?)\*/g, '$1')
      .replace(/#{1,6}\s+/g, '')
      .replace(/`{1,3}[^`]*`{1,3}/g, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[-*•]\s+/g, '')
      .replace(/[\u{1F300}-\u{1FAFF}]/gu, '')
      .replace(/[\r\n]+/g, '. ')
      .trim();
  };

  // Stop any active TTS playback (both AI Audio & Browser SpeechSynthesis)
  const stopSpeaking = useCallback(() => {
    if (htmlAudioRef.current) {
      try {
        htmlAudioRef.current.pause();
        htmlAudioRef.current.currentTime = 0;
      } catch {}
    }
    if (synthRef.current) {
      try {
        synthRef.current.cancel();
      } catch {}
    }
    setCurrentlyPlayingId(null);
    setSynthesizingMsgId(null);
    setVoiceModalStatus((prev) => (prev === 'speaking' ? 'idle' : prev));
  }, []);

  // Unlock iOS Safari WebKit HTMLAudioElement & SpeechSynthesis on first touch/click gesture
  useEffect(() => {
    const unlockAudio = () => {
      if (!htmlAudioRef.current && typeof Audio !== 'undefined') {
        const silentAudio = new Audio();
        (silentAudio as any).playsInline = true;
        silentAudio.preload = 'auto';
        htmlAudioRef.current = silentAudio;
      }
      if (synthRef.current) {
        try {
          synthRef.current.getVoices();
        } catch {}
      }
    };
    window.addEventListener('touchstart', unlockAudio, { once: true, passive: true });
    window.addEventListener('click', unlockAudio, { once: true, passive: true });
    return () => {
      window.removeEventListener('touchstart', unlockAudio);
      window.removeEventListener('click', unlockAudio);
    };
  }, []);

  // Browser Web Speech API fallback/fast TTS
  const speakWithBrowserTTS = useCallback(
    (cleanText: string, messageId?: string, langOverride?: VoiceLanguage, onComplete?: () => void) => {
      if (!synthRef.current || isMuted) {
        if (onComplete) onComplete();
        return;
      }

      synthRef.current.cancel();
      const targetLang = langOverride || selectedLanguage;

      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.rate = speechRate;
      utterance.pitch = 1.0;
      utterance.lang = targetLang.ttsCode;

      const voices = synthRef.current.getVoices();
      const langPrefix = targetLang.ttsCode.split('-')[0].toLowerCase();
      const exactVoice = voices.find(
        (v) => v.lang.toLowerCase() === targetLang.ttsCode.toLowerCase()
      );
      const prefixVoice = voices.find((v) =>
        v.lang.toLowerCase().startsWith(langPrefix)
      );
      const indianEnglishVoice = voices.find((v) =>
        v.lang.toLowerCase().includes('in')
      );

      if (exactVoice) {
        utterance.voice = exactVoice;
      } else if (prefixVoice) {
        utterance.voice = prefixVoice;
      } else if (indianEnglishVoice) {
        utterance.voice = indianEnglishVoice;
      }

      if (messageId) setCurrentlyPlayingId(messageId);
      setVoiceModalStatus((prev) => (prev !== 'idle' || isVoiceModalOpen ? 'speaking' : prev));

      utterance.onend = () => {
        setCurrentlyPlayingId(null);
        setVoiceModalStatus((prev) => (prev === 'speaking' ? 'idle' : prev));
        if (onComplete) onComplete();
      };

      utterance.onerror = () => {
        setCurrentlyPlayingId(null);
        setVoiceModalStatus((prev) => (prev === 'speaking' ? 'idle' : prev));
        if (onComplete) onComplete();
      };

      synthRef.current.speak(utterance);
    },
    [selectedLanguage, speechRate, isMuted, isVoiceModalOpen]
  );

  // Unified Speak Function (Gemini AI Neural TTS with Browser TTS Fallback)
  const speakText = useCallback(
    async (
      rawText: string,
      messageId?: string,
      onComplete?: () => void,
      langOverride?: VoiceLanguage
    ) => {
      if (isMuted) {
        if (onComplete) onComplete();
        return;
      }

      stopSpeaking();

      const clean = cleanTextForSpeech(rawText);
      if (!clean) {
        if (onComplete) onComplete();
        return;
      }

      const targetLang = langOverride || selectedLanguage;

      if (ttsEngine === 'browser') {
        speakWithBrowserTTS(clean, messageId, targetLang, onComplete);
        return;
      }

      // Gemini Neural AI TTS
      const cacheKey = `${targetLang.code}:${selectedVoicePersona.id}:${clean.slice(0, 220)}`;
      try {
        if (messageId) setSynthesizingMsgId(messageId);
        setVoiceModalStatus((prev) => (prev !== 'idle' || isVoiceModalOpen ? 'speaking' : prev));

        let dataUri = ttsCacheRef.current.get(cacheKey);
        if (!dataUri) {
          const { audioBase64, mimeType } = await synthesizeSpeechAudio(
            clean,
            targetLang.name,
            targetLang.nativeName,
            selectedVoicePersona.id
          );
          dataUri = `data:${mimeType || 'audio/wav'};base64,${audioBase64}`;
          ttsCacheRef.current.set(cacheKey, dataUri);
        }

        setSynthesizingMsgId(null);
        if (messageId) setCurrentlyPlayingId(messageId);

        const audio = htmlAudioRef.current || new Audio();
        (audio as any).playsInline = true;
        audio.src = dataUri;
        audio.playbackRate = speechRate;
        htmlAudioRef.current = audio;

        audio.onended = () => {
          setCurrentlyPlayingId(null);
          setVoiceModalStatus((prev) => (prev === 'speaking' ? 'idle' : prev));
          if (onComplete) onComplete();
        };

        audio.onerror = () => {
          setCurrentlyPlayingId(null);
          // Fallback to browser TTS if audio element fails
          speakWithBrowserTTS(clean, messageId, targetLang, onComplete);
        };

        await audio.play();
      } catch (err) {
        console.warn('Gemini Neural TTS unavailable, falling back to browser TTS:', err);
        setSynthesizingMsgId(null);
        speakWithBrowserTTS(clean, messageId, targetLang, onComplete);
      }
    },
    [
      isMuted,
      stopSpeaking,
      selectedLanguage,
      ttsEngine,
      selectedVoicePersona,
      speechRate,
      isVoiceModalOpen,
      speakWithBrowserTTS,
    ]
  );

  // Translate an existing message into the currently selected Indian language & optionally read it aloud
  const handleTranslateAndSpeak = async (msg: ChatMessage, speakAfter = true) => {
    if (translatingMsgId) return;
    setTranslatingMsgId(msg.id);
    try {
      const translated = await translateChatMessage(
        msg.text,
        selectedLanguage.name,
        selectedLanguage.nativeName
      );
      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, text: translated } : m))
      );
      if (speakAfter) {
        await speakText(translated, msg.id, undefined, selectedLanguage);
      }
    } catch (err: any) {
      setSpeechError(`Translation error: ${err.message || 'Could not translate message.'}`);
    } finally {
      setTranslatingMsgId(null);
    }
  };

  // Cleanup audio & mic streams on unmount
  const cleanupMicStream = useCallback(() => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (audioContextRef.current) {
      try {
        audioContextRef.current.close();
      } catch {}
      audioContextRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    setMicLevel(0);
  }, []);

  useEffect(() => {
    return () => {
      stopSpeaking();
      cleanupMicStream();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {}
      }
    };
  }, [stopSpeaking, cleanupMicStream]);

  // Send message to WeatherGPT
  const handleSend = async (textToSend = input, isFromVoice = false) => {
    const trimmed = textToSend.trim();
    if (!trimmed || isLoading) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      text: trimmed,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setInterimTranscript('');
    setIsLoading(true);
    if (isVoiceModalOpen) {
      setVoiceModalStatus('thinking');
    }

    try {
      const reply = await sendChatMessage(
        trimmed,
        weatherData,
        userProfile,
        messages,
        selectedLanguage.name,
        selectedLanguage.nativeName,
        selectedLanguage.code
      );

      const botMsgId = `bot-${Date.now()}`;
      const botMsg: ChatMessage = {
        id: botMsgId,
        sender: 'assistant',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        text: reply,
      };

      setMessages((prev) => [...prev, botMsg]);

      // Speak response if Auto-Speak is enabled or user is in Voice Mode
      if (!isMuted && (autoSpeakEnabled || isFromVoice || isVoiceModalOpen)) {
        await speakText(reply, botMsgId, () => {
          if (continuousVoiceMode && isVoiceModalOpen) {
            setTimeout(() => {
              startListening(true);
            }, 500);
          }
        });
      } else if (isVoiceModalOpen) {
        setVoiceModalStatus('idle');
      }
    } catch (err: any) {
      const errorMsg: ChatMessage = {
        id: `err-${Date.now()}`,
        sender: 'assistant',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        text: `I couldn't reach the meteorological reasoning engine right now: ${
          err.message || 'Please try again.'
        }`,
      };
      setMessages((prev) => [...prev, errorMsg]);
      if (isVoiceModalOpen) setVoiceModalStatus('idle');
    } finally {
      setIsLoading(false);
    }
  };

  // Process transcribed text according to user's chosen voiceInputMode
  const handleFinalTranscript = (transcriptText: string, fromModal: boolean) => {
    const cleaned = transcriptText.trim();
    if (!cleaned) return;

    setInterimTranscript('');
    latestInterimRef.current = '';

    if (fromModal || isVoiceModalOpen || voiceInputMode === 'auto-send') {
      handleSend(cleaned, true);
    } else {
      setInput((prev) => (prev ? `${prev} ${cleaned}` : cleaned));
    }
  };

  // Convert Blob to base64 string
  const blobToBase64 = (blob: Blob): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  };

  // Start Hybrid Speech-to-Text (MediaRecorder + Gemini Neural STT + Web Speech API Interim)
  const startListening = async (fromModal = false) => {
    setSpeechError(null);
    stopSpeaking();
    browserTranscriptCapturedRef.current = false;
    latestInterimRef.current = '';
    setInterimTranscript('');

    // Detect iOS / iPadOS to prevent simultaneous SpeechRecognition + getUserMedia mic contention
    const isIOSDevice =
      typeof navigator !== 'undefined' &&
      (/iphone|ipad|ipod/i.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
    const hasMediaRecorder =
      typeof window !== 'undefined' &&
      typeof MediaRecorder !== 'undefined' &&
      Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

    // 1. Start Web Speech API in parallel on non-iOS (or on iOS if MediaRecorder is unavailable)
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (SpeechRecognition && (!isIOSDevice || !hasMediaRecorder)) {
      try {
        if (recognitionRef.current) {
          try {
            recognitionRef.current.abort();
          } catch {}
        }
        const recognition = new SpeechRecognition();
        recognition.lang = selectedLanguage.sttCode;
        recognition.continuous = false;
        recognition.interimResults = true;
        recognition.maxAlternatives = 1;

        recognition.onresult = (event: any) => {
          let finalStr = '';
          let interimStr = '';
          for (let i = event.resultIndex; i < event.results.length; ++i) {
            if (event.results[i].isFinal) {
              finalStr += event.results[i][0].transcript;
            } else {
              interimStr += event.results[i][0].transcript;
            }
          }
          if (interimStr) {
            latestInterimRef.current = interimStr;
            setInterimTranscript(interimStr);
          }
          if (finalStr.trim()) {
            latestInterimRef.current = finalStr.trim();
            setInterimTranscript(finalStr.trim());
          }
        };

        recognition.onerror = () => {
          // Handled gracefully by MediaRecorder + Gemini Neural STT
        };

        recognitionRef.current = recognition;
        recognition.start();
      } catch {
        // Fallback to MediaRecorder only
      }
    }

    // 2. Start Microphone Stream + Audio Level Visualizer + MediaRecorder for Gemini Neural STT
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        mediaStreamRef.current = stream;

        // Audio level visualizer + silence detector
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx) {
          const audioCtx = new AudioCtx();
          if (audioCtx.state === 'suspended') {
            await audioCtx.resume().catch(() => {});
          }
          audioContextRef.current = audioCtx;
          const source = audioCtx.createMediaStreamSource(stream);
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 256;
          source.connect(analyser);

          const dataArray = new Uint8Array(analyser.frequencyBinCount);
          let spokeAtLeastOnce = false;
          let silenceStart = Date.now();

          const updateMeter = () => {
            if (!mediaStreamRef.current) return;
            analyser.getByteFrequencyData(dataArray);
            let sum = 0;
            for (let i = 0; i < dataArray.length; i++) {
              sum += dataArray[i];
            }
            const avg = sum / dataArray.length;
            const normalized = Math.min(100, Math.round((avg / 90) * 100));
            setMicLevel(normalized);

            if (normalized > 16) {
              spokeAtLeastOnce = true;
              silenceStart = Date.now();
            } else if (spokeAtLeastOnce && Date.now() - silenceStart > 2100) {
              // Auto-stop after ~2.1 seconds of silence once speech was detected
              stopListening(fromModal);
              return;
            }

            animFrameRef.current = requestAnimationFrame(updateMeter);
          };
          animFrameRef.current = requestAnimationFrame(updateMeter);
        }

        const supportedMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : MediaRecorder.isTypeSupported('audio/aac')
          ? 'audio/aac'
          : '';

        const recorder = supportedMime
          ? new MediaRecorder(stream, { mimeType: supportedMime })
          : new MediaRecorder(stream);

        audioChunksRef.current = [];
        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) {
            audioChunksRef.current.push(e.data);
          }
        };

        recorder.onstop = async () => {
          const chunks = audioChunksRef.current;
          cleanupMicStream();

          if (chunks.length === 0) {
            if (latestInterimRef.current.trim()) {
              handleFinalTranscript(latestInterimRef.current, fromModal);
            } else if (fromModal || isVoiceModalOpen) {
              setVoiceModalStatus('idle');
            }
            return;
          }

          const fallbackMime = isIOSDevice ? 'audio/mp4' : 'audio/webm';
          const audioBlob = new Blob(chunks, {
            type: recorder.mimeType || supportedMime || fallbackMime,
          });

          // Transcribe via Gemini Neural STT (/api/stt) for accurate Indian script recognition
          setIsTranscribingAudio(true);
          if (fromModal || isVoiceModalOpen) {
            setVoiceModalStatus('transcribing');
          }

          try {
            const base64Audio = await blobToBase64(audioBlob);
            const geminiTranscript = await transcribeSpeechAudio(
              base64Audio,
              audioBlob.type || 'audio/webm',
              selectedLanguage.name,
              selectedLanguage.nativeName,
              selectedLanguage.sttCode
            );

            const finalResult = geminiTranscript.trim() || latestInterimRef.current.trim();
            if (finalResult) {
              handleFinalTranscript(finalResult, fromModal);
            } else {
              if (fromModal || isVoiceModalOpen) setVoiceModalStatus('idle');
              setSpeechError(
                `No clear speech detected in ${selectedLanguage.nativeName}. Please speak clearly near the microphone.`
              );
            }
          } catch (err) {
            // If Gemini STT fails, use browser interim/final transcript if captured
            if (latestInterimRef.current.trim()) {
              handleFinalTranscript(latestInterimRef.current, fromModal);
            } else {
              if (fromModal || isVoiceModalOpen) setVoiceModalStatus('idle');
              setSpeechError('Could not transcribe voice input. Please try again.');
            }
          } finally {
            setIsTranscribingAudio(false);
          }
        };

        mediaRecorderRef.current = recorder;
        recorder.start(250);
        setIsListening(true);
        if (fromModal || isVoiceModalOpen) {
          setVoiceModalStatus('listening');
        }
        return;
      } catch (err: any) {
        console.warn('getUserMedia microphone error:', err);
        cleanupMicStream();
        if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
          setSpeechError(
            'Microphone access was denied. Please allow microphone permission in your browser address bar.'
          );
          setIsListening(false);
          if (fromModal || isVoiceModalOpen) setVoiceModalStatus('idle');
          return;
        }
      }
    }

    // If getUserMedia wasn't available but SpeechRecognition is running
    if (recognitionRef.current) {
      setIsListening(true);
      if (fromModal || isVoiceModalOpen) setVoiceModalStatus('listening');
    } else {
      setSpeechError('Voice input is not supported in this browser environment.');
    }
  };

  // Stop listening and trigger transcription
  const stopListening = (fromModal = false) => {
    setIsListening(false);

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
        return;
      } catch {}
    }

    cleanupMicStream();
    if (latestInterimRef.current.trim()) {
      handleFinalTranscript(latestInterimRef.current, fromModal);
    } else if (voiceModalStatus === 'listening') {
      setVoiceModalStatus('idle');
    }
  };

  // Switch active language and add a helpful localized greeting or notice
  const handleSelectLanguage = (lang: VoiceLanguage) => {
    setSelectedLanguage(lang);
    setIsLangDropdownOpen(false);
    stopSpeaking();
    if (isListening) {
      stopListening(false);
    }
  };

  // Open Fullscreen Voice Mode Modal
  const openVoiceModal = () => {
    setIsVoiceModalOpen(true);
    setVoiceModalStatus('idle');
    setTimeout(() => {
      startListening(true);
    }, 350);
  };

  const closeVoiceModal = () => {
    setIsVoiceModalOpen(false);
    stopListening(false);
    stopSpeaking();
    setVoiceModalStatus('idle');
  };

  return (
    <section
      aria-label="Multilingual Meteorological Voice and Chat Assistant"
      className="rounded-xl bg-slate-950/90 border border-slate-800 p-4 md:p-6 flex flex-col h-[760px] relative"
    >
      {/* Top Header with Multilingual Voice Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center shrink-0">
            <Bot className="w-5 h-5 text-cyan-400" />
          </div>
          <div>
            <h3 className="text-base font-display font-semibold text-white flex items-center gap-2">
              <span>WeatherGPT Indian & Global Voice Meteorologist</span>
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
            </h3>
            <p className="text-xs text-slate-300">
              Active Channel:{' '}
              <strong className="text-cyan-300">
                {selectedLanguage.nativeName} ({selectedLanguage.name})
              </strong>{' '}
              · {weatherData.location.name}
            </p>
          </div>
        </div>

        {/* Right Controls: Voice Persona, Auto-Speak, Language Dropdown & Voice Mode */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Voice Persona Selector */}
          <select
            value={selectedVoicePersona.id}
            onChange={(e) => {
              const found = VOICE_PERSONAS.find((v) => v.id === e.target.value);
              if (found) setSelectedVoicePersona(found);
            }}
            className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-xs font-medium text-slate-200 border border-slate-800 focus:outline-none focus:border-cyan-400"
            title="Select Neural TTS Voice Persona"
          >
            {VOICE_PERSONAS.map((vp) => (
              <option key={vp.id} value={vp.id}>
                Voice: {vp.label} ({vp.tone})
              </option>
            ))}
          </select>

          {/* Auto-Read Replies Toggle */}
          <button
            type="button"
            onClick={() => {
              const next = !autoSpeakEnabled;
              setAutoSpeakEnabled(next);
              if (!next) stopSpeaking();
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
              autoSpeakEnabled && !isMuted
                ? 'bg-emerald-950/60 text-emerald-300 border-emerald-500/40'
                : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
            }`}
            title="Automatically read assistant replies aloud (Text-to-Speech)"
          >
            {autoSpeakEnabled && !isMuted ? (
              <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-slate-400" />
            )}
            <span>{autoSpeakEnabled && !isMuted ? 'Auto-Speak ON' : 'Auto-Speak OFF'}</span>
          </button>

          {/* Language Selector Dropdown */}
          <div className="relative" ref={langDropdownRef}>
            <button
              type="button"
              onClick={() => setIsLangDropdownOpen(!isLangDropdownOpen)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-cyan-300 border border-slate-800 transition-colors whitespace-nowrap cursor-pointer"
              title="Select Indian or Global Language"
            >
              <Globe className="w-3.5 h-3.5 text-cyan-400" />
              <span>{selectedLanguage.nativeName}</span>
              <span className="text-[11px] text-slate-400">({selectedLanguage.name})</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>

            {isLangDropdownOpen && (
              <div className="absolute right-0 mt-1.5 w-72 max-h-96 overflow-y-auto rounded-lg bg-slate-950 border border-slate-800 p-2 z-50 divide-y divide-slate-800">
                <div className="px-2.5 py-1.5 text-xs font-semibold text-slate-300 flex items-center justify-between">
                  <span>Hindi, English & Indian Languages</span>
                  <span className="text-[11px] font-mono tabular-nums text-cyan-400">{SUPPORTED_LANGUAGES.length} supported</span>
                </div>
                <div className="py-1.5 space-y-1">
                  {SUPPORTED_LANGUAGES.map((lang) => {
                    const isSelected = selectedLanguage.code === lang.code;
                    return (
                      <button
                        key={lang.code}
                        type="button"
                        onClick={() => handleSelectLanguage(lang)}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-cyan-950/60 text-cyan-200 font-semibold border border-cyan-500/40'
                            : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                        }`}
                      >
                        <div className="flex flex-col items-start text-left">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-white">{lang.nativeName}</span>
                            <span className="text-xs text-slate-300">· {lang.name}</span>
                          </div>
                          <span className="text-[10px] text-slate-400">{lang.region}</span>
                        </div>
                        {isSelected && <Check className="w-4 h-4 text-cyan-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Fullscreen Live Voice Conversation Button */}
          <button
            type="button"
            onClick={openVoiceModal}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-xs font-semibold text-slate-950 transition-colors whitespace-nowrap cursor-pointer"
            title="Launch Hands-Free Voice Conversation Mode"
          >
            <Radio className="w-3.5 h-3.5 text-slate-950" />
            <span>Live Voice Mode</span>
          </button>

          {/* Reset Conversation */}
          <button
            type="button"
            onClick={() => {
              stopSpeaking();
              setMessages([
                {
                  id: `welcome-${Date.now()}`,
                  sender: 'assistant',
                  timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                  text: selectedLanguage.welcomeGreeting,
                },
              ]);
            }}
            title="Reset conversation"
            className="p-1.5 rounded-lg border border-slate-800 hover:bg-slate-900 text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Quick-Switch Bar for Hindi, English & Major Indian Languages */}
      <div className="py-2.5 border-b border-slate-800 shrink-0 space-y-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <span className="text-[11px] text-slate-400 font-medium whitespace-nowrap mr-1 flex items-center gap-1">
            <Languages className="w-3.5 h-3.5 text-cyan-400" />
            <span>Language:</span>
          </span>
          {SUPPORTED_LANGUAGES.map((lang) => {
            const active = selectedLanguage.code === lang.code;
            return (
              <button
                key={lang.code}
                type="button"
                onClick={() => handleSelectLanguage(lang)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors shrink-0 cursor-pointer ${
                  active
                    ? 'bg-cyan-500 text-slate-950 font-semibold'
                    : 'bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white border border-slate-800'
                }`}
              >
                {lang.nativeName}
                {lang.name !== lang.nativeName ? ` · ${lang.name.replace(' (India)', '')}` : ''}
              </button>
            );
          })}
        </div>

        {/* Localized Sample Voice/Chat Prompts for Selected Indian Language */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
          <span className="text-[11px] text-slate-400 whitespace-nowrap mr-1">Queries:</span>
          {selectedLanguage.samplePrompts.map((item, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => handleSend(item.prompt)}
              disabled={isLoading || isListening || isTranscribingAudio}
              className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-cyan-200 border border-slate-800 text-xs whitespace-nowrap transition-colors disabled:opacity-50 cursor-pointer"
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Speech / Microphone Status & Error Banner */}
      {speechError && (
        <div className="mt-2 p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs flex items-center justify-between gap-2 shrink-0">
          <span>{speechError}</span>
          <button
            type="button"
            onClick={() => setSpeechError(null)}
            className="text-rose-300 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Messages Scroll Area */}
      <div className="flex-1 overflow-y-auto py-4 space-y-4 pr-1">
        {messages.map((msg) => {
          const isPlayingThis = currentlyPlayingId === msg.id;
          const isSynthesizingThis = synthesizingMsgId === msg.id;
          const isTranslatingThis = translatingMsgId === msg.id;

          return (
            <div
              key={msg.id}
              className={`flex items-start gap-3 ${
                msg.sender === 'user' ? 'flex-row-reverse' : 'flex-row'
              }`}
            >
              {/* Avatar */}
              <div
                className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 text-xs font-bold ${
                  msg.sender === 'user'
                    ? 'bg-cyan-500 text-slate-950'
                    : 'bg-slate-900 text-cyan-400 border border-slate-800'
                }`}
              >
                {msg.sender === 'user' ? (
                  <User className="w-4 h-4" />
                ) : (
                  <Bot className="w-3.5 h-3.5" />
                )}
              </div>

              {/* Message Bubble */}
              <div
                className={`max-w-[85%] sm:max-w-[80%] rounded-xl p-4 text-sm leading-relaxed relative ${
                  msg.sender === 'user'
                    ? 'bg-cyan-600 text-white rounded-tr-none'
                    : 'bg-slate-900/90 text-slate-100 rounded-tl-none border border-slate-800'
                }`}
              >
                <div className="whitespace-pre-wrap">{msg.text}</div>

                {/* Bubble Footer with Timestamp, TTS Read-Aloud & Instant Indian Language Translation */}
                <div className="flex flex-wrap items-center justify-between gap-2 mt-3 pt-2 border-t border-white/10 text-[11px]">
                  <span className={`tabular-nums ${msg.sender === 'user' ? 'text-sky-200' : 'text-slate-400'}`}>
                    {msg.timestamp}
                  </span>

                  <div className="flex items-center gap-1.5">
                    {/* Translate & Speak in Selected Language button */}
                    {msg.sender === 'assistant' && (
                      <button
                        type="button"
                        onClick={() => handleTranslateAndSpeak(msg, true)}
                        disabled={Boolean(isTranslatingThis || isSynthesizingThis)}
                        className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white border border-white/10 transition-colors disabled:opacity-50 whitespace-nowrap"
                        title={`Translate message to ${selectedLanguage.nativeName} (${selectedLanguage.name}) and read aloud`}
                      >
                        {isTranslatingThis ? (
                          <Loader2 className="w-3 h-3 animate-spin text-sky-400" />
                        ) : (
                          <Wand2 className="w-3 h-3 text-sky-400" />
                        )}
                        <span>
                          {isTranslatingThis
                            ? `Translating to ${selectedLanguage.nativeName}...`
                            : `In ${selectedLanguage.nativeName}`}
                        </span>
                      </button>
                    )}

                    {/* Listen / Stop TTS Button (available on both assistant and user messages) */}
                    <button
                      type="button"
                      onClick={() => {
                        if (isPlayingThis || isSynthesizingThis) {
                          stopSpeaking();
                        } else {
                          speakText(msg.text, msg.id);
                        }
                      }}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold transition-colors whitespace-nowrap ${
                        isPlayingThis || isSynthesizingThis
                          ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/40'
                          : msg.sender === 'user'
                          ? 'bg-sky-700/70 hover:bg-sky-700 text-sky-100 border border-white/15'
                          : 'bg-white/10 hover:bg-white/20 text-slate-200 hover:text-white border border-white/10'
                      }`}
                      title={
                        isPlayingThis
                          ? 'Stop reading aloud'
                          : `Read aloud in ${selectedLanguage.nativeName} (${selectedLanguage.name})`
                      }
                    >
                      {isSynthesizingThis ? (
                        <>
                          <Loader2 className="w-3 h-3 animate-spin text-emerald-300" />
                          <span> Preparing Voice...</span>
                        </>
                      ) : isPlayingThis ? (
                        <>
                          <Square className="w-3 h-3 fill-current" />
                          <span>Stop</span>
                          <span className="flex items-center gap-0.5 ml-1">
                            <span className="w-0.5 h-2 bg-emerald-400 animate-pulse" />
                            <span className="w-0.5 h-3.5 bg-emerald-400 animate-pulse" />
                            <span className="w-0.5 h-1.5 bg-emerald-400 animate-pulse" />
                          </span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-3.5 h-3.5 text-sky-300" />
                          <span>Listen ({selectedLanguage.nativeName})</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}

        {/* Live Voice Recording / Interim Transcript Bubble */}
        {(isListening || isTranscribingAudio) && (
          <div className="flex items-start gap-3 flex-row-reverse">
            <div className="w-7 h-7 rounded-xl bg-rose-500 text-white flex items-center justify-center shrink-0 animate-pulse">
              <Mic className="w-4 h-4" />
            </div>
            <div className="max-w-[80%] rounded-2xl rounded-tr-none p-3.5 bg-slate-800/90 border border-rose-500/40 text-white text-sm space-y-2">
              <div className="flex items-center justify-between gap-4">
                <span className="text-xs font-semibold text-rose-300 flex items-center gap-1.5">
                  <AudioLines className="w-3.5 h-3.5 animate-pulse" />
                  {isTranscribingAudio
                    ? `Transcribing ${selectedLanguage.nativeName} (${selectedLanguage.name}) speech...`
                    : `Listening in ${selectedLanguage.nativeName} (${selectedLanguage.name})...`}
                </span>
                {isListening && (
                  <button
                    type="button"
                    onClick={() => stopListening(false)}
                    className="px-2 py-0.5 rounded-md bg-rose-500 hover:bg-rose-400 text-[11px] font-semibold text-white"
                  >
                    Done Speaking
                  </button>
                )}
              </div>

              {/* Live Microphone Audio Level Meter */}
              {isListening && (
                <div className="w-full bg-slate-950/80 h-1.5 rounded-full overflow-hidden">
                  <div
                    className="bg-gradient-to-r from-sky-400 via-emerald-400 to-rose-400 h-full transition-all duration-75"
                    style={{ width: `${Math.max(8, micLevel)}%` }}
                  />
                </div>
              )}

              <p className="text-xs text-slate-200 italic">
                {interimTranscript
                  ? `"${interimTranscript}..."`
                  : isTranscribingAudio
                  ? 'Converting your voice into text with Gemini Neural STT...'
                  : `Speak naturally in ${selectedLanguage.nativeName} or English...`}
              </p>
            </div>
          </div>
        )}

        {/* Assistant Thinking Indicator */}
        {isLoading && (
          <div className="flex items-start gap-3">
            <div className="w-7 h-7 rounded-lg bg-slate-900 text-cyan-400 border border-slate-800 flex items-center justify-center shrink-0">
              <Bot className="w-3.5 h-3.5" />
            </div>
            <div className="bg-slate-900/90 rounded-xl rounded-tl-none p-4 border border-slate-800 text-slate-300 text-sm flex items-center gap-2.5">
              <Loader2 className="w-4 h-4 animate-spin text-cyan-400 shrink-0" />
              <span>
                Synthesizing meteorological response in{' '}
                <strong className="text-white">
                  {selectedLanguage.nativeName} ({selectedLanguage.name})
                </strong>
                ...
              </span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Bottom Voice & Text Input Dock */}
      <div className="pt-3 border-t border-slate-800 shrink-0 space-y-2.5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="flex items-center gap-2"
        >
          {/* Speech-to-Text Microphone Button */}
          <button
            type="button"
            onClick={() => {
              if (isListening) {
                stopListening(false);
              } else {
                startListening(false);
              }
            }}
            disabled={isTranscribingAudio || isLoading}
            className={`px-3.5 py-2.5 rounded-xl border transition-all flex items-center gap-1.5 shrink-0 font-semibold text-xs ${
              isListening
                ? 'bg-rose-600 text-white border-rose-400 shadow-lg shadow-rose-500/30 animate-pulse'
                : isTranscribingAudio
                ? 'bg-indigo-600/60 text-white border-indigo-400/40'
                : 'bg-slate-800 hover:bg-slate-700 text-sky-300 hover:text-white border-sky-500/30'
            }`}
            title={
              isListening
                ? 'Click to finish speaking and transcribe'
                : `Speak in ${selectedLanguage.nativeName} (${selectedLanguage.name})`
            }
          >
            {isTranscribingAudio ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span className="hidden sm:inline">Transcribing...</span>
              </>
            ) : isListening ? (
              <>
                <MicOff className="w-4 h-4" />
                <span className="hidden sm:inline">Stop Mic</span>
              </>
            ) : (
              <>
                <Mic className="w-4 h-4 text-sky-400" />
                <span className="hidden sm:inline">Speak ({selectedLanguage.nativeName})</span>
              </>
            )}
          </button>

          {/* Text Input */}
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              isListening
                ? `Listening in ${selectedLanguage.nativeName}... speak now`
                : `Ask by voice or type in ${selectedLanguage.nativeName} (${selectedLanguage.name})...`
            }
            className="flex-1 px-4 py-2.5 bg-slate-950/85 border border-white/15 rounded-xl text-sm text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/50"
          />

          {/* Read Typed Input Aloud Button (TTS preview of user input) */}
          {input.trim() && (
            <button
              type="button"
              onClick={() => speakText(input)}
              className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-white/10 transition-colors shrink-0"
              title="Read typed text aloud (Text-to-Speech)"
            >
              <Volume2 className="w-4 h-4 text-sky-400" />
            </button>
          )}

          {/* Send Button */}
          <button
            type="submit"
            disabled={isLoading || isTranscribingAudio || !input.trim()}
            className="px-4 py-2.5 bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-white rounded-xl text-sm font-semibold flex items-center gap-1.5 transition-colors shadow-lg shadow-sky-500/20 shrink-0"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>

        {/* Voice Controls Status Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 px-1">
          <div className="flex flex-wrap items-center gap-3">
            {/* STT Action Mode: Auto-Send vs Dictate to Input */}
            <div className="flex items-center gap-1 bg-slate-950/60 p-0.5 rounded-lg border border-white/10">
              <button
                type="button"
                onClick={() => setVoiceInputMode('auto-send')}
                className={`px-2 py-0.5 rounded-md transition-colors ${
                  voiceInputMode === 'auto-send'
                    ? 'bg-sky-500/25 text-sky-300 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="Automatically send voice message after speaking"
              >
                Mic: Auto-Send
              </button>
              <button
                type="button"
                onClick={() => setVoiceInputMode('dictate')}
                className={`px-2 py-0.5 rounded-md transition-colors ${
                  voiceInputMode === 'dictate'
                    ? 'bg-sky-500/25 text-sky-300 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="Transcribe speech into the text box so you can edit before sending"
              >
                Mic: Dictate to Text
              </button>
            </div>

            {/* TTS Engine Mode: Gemini Neural AI vs Browser Native */}
            <div className="flex items-center gap-1 bg-slate-950/60 p-0.5 rounded-lg border border-white/10">
              <button
                type="button"
                onClick={() => setTtsEngine('ai')}
                className={`px-2 py-0.5 rounded-md transition-colors ${
                  ttsEngine === 'ai'
                    ? 'bg-indigo-500/30 text-indigo-200 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="Use Gemini Neural TTS for natural Indian language pronunciation"
              >
                Neural AI Voice
              </button>
              <button
                type="button"
                onClick={() => setTtsEngine('browser')}
                className={`px-2 py-0.5 rounded-md transition-colors ${
                  ttsEngine === 'browser'
                    ? 'bg-indigo-500/30 text-indigo-200 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="Use Browser Native SpeechSynthesis"
              >
                Browser Voice
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Playback Speed */}
            <div className="flex items-center gap-1">
              <span>Speed:</span>
              {[0.9, 1.0, 1.15].map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => setSpeechRate(rate)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold tabular-nums ${
                    speechRate === rate
                      ? 'bg-sky-500/30 text-sky-300 border border-sky-500/40'
                      : 'hover:text-slate-200'
                  }`}
                >
                  {rate}x
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                const nextMute = !isMuted;
                setIsMuted(nextMute);
                if (nextMute) stopSpeaking();
              }}
              className="hover:text-slate-200 flex items-center gap-1"
              title="Toggle Mute"
            >
              {isMuted ? (
                <VolumeX className="w-3.5 h-3.5 text-rose-400" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-sky-400" />
              )}
              <span>{isMuted ? 'Muted' : 'Audio On'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* ======================================================== */}
      {/* FULLSCREEN INTERACTIVE MULTILINGUAL VOICE MODAL          */}
      {/* ======================================================== */}
      {isVoiceModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/90 backdrop-blur-md animate-fadeIn">
          <div className="w-full max-w-xl rounded-3xl bg-slate-900 border border-white/20 p-6 sm:p-8 shadow-2xl flex flex-col items-center justify-between min-h-[520px] relative overflow-hidden">
            {/* Modal Header */}
            <div className="w-full flex items-center justify-between pb-4 border-b border-white/10 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-sky-500/20 text-sky-400 border border-sky-500/30 flex items-center justify-center">
                  <Radio className="w-4 h-4 animate-pulse text-sky-400" />
                </div>
                <div>
                  <h4 className="text-base font-bold text-white">
                    Hands-Free Indian & Global Voice Assistant
                  </h4>
                  <p className="text-xs text-slate-400">
                    Active Language: <strong className="text-sky-300">{selectedLanguage.nativeName} ({selectedLanguage.name})</strong> · {weatherData.location.name}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={closeVoiceModal}
                className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition-colors"
                title="Exit Voice Mode"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Central Interactive Voice Orb */}
            <div className="my-auto flex flex-col items-center justify-center text-center space-y-6 py-6 w-full">
              <div className="relative flex items-center justify-center">
                {/* Outer Pulse Ring */}
                <div
                  className={`absolute w-44 h-44 rounded-full transition-all duration-500 ${
                    voiceModalStatus === 'listening'
                      ? 'bg-rose-500/20 animate-ping'
                      : voiceModalStatus === 'speaking'
                      ? 'bg-emerald-500/20 animate-pulse'
                      : voiceModalStatus === 'thinking' || voiceModalStatus === 'transcribing'
                      ? 'bg-indigo-500/20 animate-spin'
                      : 'bg-sky-500/10'
                  }`}
                />

                {/* Middle Reactive Ring */}
                <div
                  className={`absolute w-36 h-36 rounded-full transition-all duration-300 ${
                    voiceModalStatus === 'listening'
                      ? 'bg-rose-500/30 scale-110'
                      : voiceModalStatus === 'speaking'
                      ? 'bg-emerald-500/30 scale-105 animate-pulse'
                      : 'bg-white/5'
                  }`}
                />

                {/* Main Action Orb */}
                <button
                  type="button"
                  onClick={() => {
                    if (voiceModalStatus === 'listening') {
                      stopListening(true);
                    } else if (voiceModalStatus === 'speaking') {
                      stopSpeaking();
                    } else if (voiceModalStatus === 'idle') {
                      startListening(true);
                    }
                  }}
                  className={`w-28 h-28 rounded-full flex flex-col items-center justify-center shadow-2xl transition-all duration-300 relative z-10 ${
                    voiceModalStatus === 'listening'
                      ? 'bg-gradient-to-tr from-rose-600 to-red-500 text-white shadow-rose-500/50 scale-105'
                      : voiceModalStatus === 'speaking'
                      ? 'bg-gradient-to-tr from-emerald-600 to-teal-500 text-white shadow-emerald-500/50'
                      : voiceModalStatus === 'thinking' || voiceModalStatus === 'transcribing'
                      ? 'bg-gradient-to-tr from-indigo-600 to-purple-600 text-white shadow-indigo-500/50 animate-pulse'
                      : 'bg-gradient-to-tr from-sky-600 to-blue-700 text-white hover:scale-105 shadow-sky-500/40'
                  }`}
                >
                  {voiceModalStatus === 'listening' ? (
                    <Mic className="w-10 h-10 animate-bounce" />
                  ) : voiceModalStatus === 'speaking' ? (
                    <Volume2 className="w-10 h-10 animate-pulse" />
                  ) : voiceModalStatus === 'thinking' || voiceModalStatus === 'transcribing' ? (
                    <Loader2 className="w-10 h-10 animate-spin" />
                  ) : (
                    <Mic className="w-10 h-10" />
                  )}
                  <span className="text-[10px] font-bold tracking-wider mt-1.5">
                    {voiceModalStatus === 'listening'
                      ? 'Tap When Done'
                      : voiceModalStatus === 'transcribing'
                      ? 'Transcribing'
                      : voiceModalStatus === 'thinking'
                      ? 'Thinking'
                      : voiceModalStatus === 'speaking'
                      ? 'Tap to Stop'
                      : 'Tap to Speak'}
                  </span>
                </button>
              </div>

              {/* Status & Live Transcript Box */}
              <div className="max-w-md w-full space-y-2">
                <div className="text-sm font-semibold text-sky-300">
                  {selectedLanguage.nativeName} · {selectedLanguage.name} ({selectedLanguage.region})
                </div>

                <div className="text-sm font-medium text-slate-200 min-h-[3.5rem] px-4 py-3 rounded-2xl bg-slate-950/70 border border-white/10 flex items-center justify-center text-center">
                  {voiceModalStatus === 'listening'
                    ? interimTranscript ||
                      `Listening in ${selectedLanguage.nativeName}... Speak your weather question now.`
                    : voiceModalStatus === 'transcribing'
                    ? `Converting your ${selectedLanguage.nativeName} speech to text...`
                    : voiceModalStatus === 'thinking'
                    ? `Generating weather response in ${selectedLanguage.nativeName}...`
                    : voiceModalStatus === 'speaking'
                    ? `Speaking response in ${selectedLanguage.nativeName} (${selectedVoicePersona.label} voice)...`
                    : `Tap the microphone to talk in ${selectedLanguage.nativeName} (${selectedLanguage.name})`}
                </div>
              </div>
            </div>

            {/* Bottom Controls inside Voice Modal */}
            <div className="w-full pt-4 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400">Language:</span>
                <select
                  value={selectedLanguage.code}
                  onChange={(e) => {
                    const l = SUPPORTED_LANGUAGES.find((lang) => lang.code === e.target.value);
                    if (l) {
                      handleSelectLanguage(l);
                    }
                  }}
                  className="bg-slate-800 text-white text-xs rounded-xl px-3 py-1.5 border border-white/10 focus:outline-none focus:ring-2 focus:ring-sky-500/50"
                >
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.nativeName} ({lang.name})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-4 text-xs text-slate-300">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={continuousVoiceMode}
                    onChange={(e) => setContinuousVoiceMode(e.target.checked)}
                    className="rounded bg-slate-800 border-white/20 text-sky-500 focus:ring-sky-500"
                  />
                  <span>Auto-Listen Loop</span>
                </label>

                <div className="flex items-center gap-1">
                  {[0.9, 1.0, 1.15].map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => setSpeechRate(rate)}
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold tabular-nums transition-colors ${
                        speechRate === rate
                          ? 'bg-sky-500 text-white'
                          : 'bg-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      {rate}x
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
