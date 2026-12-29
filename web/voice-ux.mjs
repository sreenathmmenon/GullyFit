import { decode, hz, wave } from './message-audio.mjs'
import { audioFormat, mediaHelp } from './media-access.mjs'
import { buildSession, skips } from './compose.mjs'
import { kitTitles } from './setups.mjs'
import { still } from './kinetics/player.mjs'
import { t } from './i18n.mjs'
import { readGuards, avoidIdsFromGuards } from './comfort.mjs'

// Localized UI phrases for the core voice-to-workout loop across all 11 supported languages.
export const VOICE_UI = {
  'en-IN': {
    stripTitle: 'Ask GullyFit in your language',
    stripSub: 'Say time, equipment, or what to skip',
    speakBtn: 'Speak now',
    stopBtn: 'Done speaking',
    showBtn: 'Show my workout',
    startBtn: 'Start workout',
    watch3d: 'Watch in 3D',
    watchDemo: 'Watch demo',
    hearCue: 'Hear cue',
    changeBtn: 'Change',
    listening: 'Listening… tap when finished',
    understanding: 'Understanding your request…',
    readyPrefix: 'Ready:',
    minUnit: 'minutes',
    easy: 'light session',
    kits: { Gym: 'full gym', Dumbbells: 'dumbbells', Bodyweight: 'bodyweight only', Chair: 'chair and wall' },
    noPrefix: 'no ',
    skips: { floor: 'floor exercises', squats: 'squats', lunges: 'lunges', pushups: 'push-ups', deadlifts: 'deadlifts', bench: 'bench', rack: 'rack', bar: 'barbells', db: 'dumbbells', cable: 'cables', machines: 'machines' },
  },
  'ml-IN': {
    stripTitle: 'മലയാളത്തിൽ വ്യായാമം ചോദിക്കൂ',
    stripSub: 'സമയവും ഉപകരണങ്ങളും പറയൂ (ഉദാ: 10 മിനിറ്റ്, കസേരയും ചുവരും)',
    speakBtn: 'സംസാരിക്കൂ',
    stopBtn: 'നിർത്തുക',
    showBtn: 'എന്റെ വ്യായാമം കാണിക്കൂ',
    startBtn: 'വ്യായാമം തുടങ്ങൂ',
    watch3d: '3D ആയി കാണൂ',
    watchDemo: 'വീഡിയോ കാണൂ',
    hearCue: 'നിർദ്ദേശം കേൾക്കൂ',
    changeBtn: 'മാറ്റുക',
    listening: 'കേൾക്കുന്നു… കഴിഞ്ഞാൽ ടാപ്പ് ചെയ്യൂ',
    understanding: 'നിങ്ങളുടെ ആവശ്യം മനസ്സിലാക്കുന്നു…',
    readyPrefix: 'തയ്യാർ:',
    minUnit: 'മിനിറ്റ്',
    easy: 'ലളിതമായ വ്യായാമം',
    kits: { Gym: 'ജിം', Dumbbells: 'ഡംബെൽ', Bodyweight: 'ഉപകരണങ്ങൾ ഇല്ലാതെ', Chair: 'കസേരയും ചുവരും' },
    noPrefix: 'വേണ്ട: ',
    skips: { floor: 'തറയിലെ വ്യായാമം', squats: 'സ്ക്വാട്ട്', lunges: 'ലഞ്ച്', pushups: 'പുഷ്-അപ്പ്', deadlifts: 'ഡെഡ്‌ലിഫ്റ്റ്', bench: 'ബെഞ്ച്', rack: 'റാക്ക്', bar: 'ബാർബെൽ', db: 'ഡംബെൽ', cable: 'കേബിൾ', machines: 'മെഷീൻ' },
  },
  'hi-IN': {
    stripTitle: 'हिंदी में अपना वर्कआउट बोलें',
    stripSub: 'समय और उपकरण बताएं (जैसे: 10 मिनट, कुर्सी और दीवार)',
    speakBtn: 'बोलें',
    stopBtn: 'रुकें',
    showBtn: 'मेरा वर्कआउट दिखाएं',
    startBtn: 'वर्कआउट शुरू करें',
    watch3d: '3D में देखें',
    watchDemo: 'वीडियो देखें',
    hearCue: 'निर्देश सुनें',
    changeBtn: 'बदलें',
    listening: 'सुन रहा हूँ… खत्म होने पर टैप करें',
    understanding: 'आपका अनुरोध समझ रहा हूँ…',
    readyPrefix: 'तैयार:',
    minUnit: 'मिनट',
    easy: 'हल्का सत्र',
    kits: { Gym: 'जिम', Dumbbells: 'डंबल', Bodyweight: 'बिना उपकरण', Chair: 'कुर्सी और दीवार' },
    noPrefix: 'नहीं: ',
    skips: { floor: 'फर्श के व्यायाम', squats: 'स्क्वाट', lunges: 'लंज', pushups: 'पुश-अप', deadlifts: 'डेडलिफ्ट', bench: 'बेंच', rack: 'रैक', bar: 'बारबेल', db: 'डंबल', cable: 'केबल', machines: 'मशीन' },
  },
  'ta-IN': {
    stripTitle: 'தமிழில் உங்கள் பயிற்சியைச் சொல்லுங்கள்',
    stripSub: 'நேரம் மற்றும் உபகரணங்களைச் சொல்லுங்கள்',
    speakBtn: 'பேசுங்கள்',
    stopBtn: 'நிறுத்து',
    showBtn: 'என் பயிற்சியைக் காட்டு',
    startBtn: 'பயிற்சியைத் தொடங்கு',
    watch3d: '3D-இல் பார்',
    watchDemo: 'வீடியோ பார்',
    hearCue: 'வழிகாட்டுதல் கேள்',
    changeBtn: 'மாற்று',
    listening: 'கேட்கிறேன்… முடிந்ததும் தட்டவும்',
    understanding: 'உங்கள் விருப்பத்தைப் புரிந்துகொள்கிறேன்…',
    readyPrefix: 'தயார்:',
    minUnit: 'நிமிடங்கள்',
    easy: 'எளிய பயிற்சி',
    kits: { Gym: 'ஜிம்', Dumbbells: 'டம்பெல்', Bodyweight: 'உபகரணம் இல்லை', Chair: 'நாற்காலி மற்றும் சுவர்' },
    noPrefix: 'வேண்டாம்: ',
    skips: { floor: 'தரை பயிற்சி', squats: 'ஸ்குவாட்', lunges: 'லஞ்ச்', pushups: 'புஷ்-அப்', deadlifts: 'டெட்லிஃப்ட்', bench: 'பெஞ்ச்', rack: 'ராக்', bar: 'பார்பெல்', db: 'டம்பெல்', cable: 'கேபிள்', machines: 'இயந்திரம்' },
  },
  'te-IN': {
    stripTitle: 'తెలుగులో మీ వ్యాయామం చెప్పండి',
    stripSub: 'సమయం మరియు పరికరాలను చెప్పండి',
    speakBtn: 'మాట్లాడండి',
    stopBtn: 'ఆపండి',
    showBtn: 'నా వ్యాయామం చూపించు',
    startBtn: 'వ్యాయామం ప్రారంభించు',
    watch3d: '3D లో చూడండి',
    watchDemo: 'వీడియో చూడండి',
    hearCue: 'సూచన వినండి',
    changeBtn: 'మార్చండి',
    listening: 'వింటున్నాను… పూర్తయ్యాక ట్యాప్ చేయండి',
    understanding: 'మీ అభ్యర్థనను అర్థం చేసుకుంటున్నాను…',
    readyPrefix: 'సిద్ధం:',
    minUnit: 'నిమిషాలు',
    easy: 'తేలికపాటి వ్యాయామం',
    kits: { Gym: 'జిమ్', Dumbbells: 'డంబెల్స్', Bodyweight: 'పరికరాలు లేకుండా', Chair: 'కుర్చీ మరియు గోడ' },
    noPrefix: 'వద్దు: ',
    skips: { floor: 'నేల వ్యాయామాలు', squats: 'స్క్వాట్స్', lunges: 'లంజెస్', pushups: 'పుష్-అప్స్', deadlifts: 'డెడ్‌లిఫ్ట్', bench: 'బెంచ్', rack: 'రాక్', bar: 'బార్బెల్', db: 'డంబెల్', cable: 'కేబుల్', machines: 'మెషీన్' },
  },
  'kn-IN': {
    stripTitle: 'ಕನ್ನಡದಲ್ಲಿ ನಿಮ್ಮ ವ್ಯಾಯಾಮ ಹೇಳಿ',
    stripSub: 'ಸಮಯ ಮತ್ತು ಉಪಕರಣಗಳನ್ನು ಹೇಳಿ',
    speakBtn: 'ಮಾತನಾಡಿ',
    stopBtn: 'ನಿಲ್ಲಿಸಿ',
    showBtn: 'ನನ್ನ ವ್ಯಾಯಾಮ ತೋರಿಸಿ',
    startBtn: 'ವ್ಯಾಯಾಮ ಪ್ರಾರಂಭಿಸಿ',
    watch3d: '3D ನಲ್ಲಿ ನೋಡಿ',
    watchDemo: 'ವೀಡಿಯೊ ನೋಡಿ',
    hearCue: 'ಸೂಚನೆ ಕೇಳಿ',
    changeBtn: 'ಬದಲಾಯಿಸಿ',
    listening: 'ಕೇಳಿಸಿಕೊಳ್ಳುತ್ತಿದ್ದೇನೆ… ಮುಗಿದ ಮೇಲೆ ಟ್ಯಾಪ್ ಮಾಡಿ',
    understanding: 'ನಿಮ್ಮ ಆಯ್ಕೆಯನ್ನು ಪರಿಶೀಲಿಸುತ್ತಿದ್ದೇನೆ…',
    readyPrefix: 'ಸಿದ್ಧ:',
    minUnit: 'ನಿಮಿಷ',
    easy: 'ಸುಲಭ ವ್ಯಾಯಾಮ',
    kits: { Gym: 'ಜಿಮ್', Dumbbells: 'ಡಂಬೆಲ್', Bodyweight: 'ಉಪಕರಣ ಇಲ್ಲದೆ', Chair: 'ಕುರ್ಚಿ ಮತ್ತು ಗೋಡೆ' },
    noPrefix: 'ಬೇಡ: ',
    skips: { floor: 'ನೆಲದ ವ್ಯಾಯಾಮ', squats: 'ಸ್ಕ್ವಾಟ್', lunges: 'ಲಂಜ್', pushups: 'ಪುಶ್-ಅಪ್', deadlifts: 'ಡೆಡ್‌ಲಿಫ್ಟ್', bench: 'ಬೆಂಚ್', rack: 'ರ್ಯಾಕ್', bar: 'ಬಾರ್ಬೆಲ್', db: 'ಡಂಬೆಲ್', cable: 'ಕೇಬಲ್', machines: 'ಯಂತ್ರ' },
  },
  'mr-IN': {
    stripTitle: 'मराठीत तुमचा व्यायाम सांगा',
    stripSub: 'वेळ आणि साधने सांगा',
    speakBtn: 'बोला',
    stopBtn: 'थांबा',
    showBtn: 'माझा व्यायाम दाखवा',
    startBtn: 'व्यायाम सुरू करा',
    watch3d: '3D मध्ये पहा',
    watchDemo: 'व्हिडिओ पहा',
    hearCue: 'सूचना ऐका',
    changeBtn: 'बदला',
    listening: 'ऐकत आहे… पूर्ण झाल्यावर टॅप करा',
    understanding: 'तुमची विनंती समजून घेत आहे…',
    readyPrefix: 'तयार:',
    minUnit: 'मिनिटे',
    easy: 'हलका व्यायाम',
    kits: { Gym: 'जिम', Dumbbells: 'डंबेल', Bodyweight: 'साधनांशिवाय', Chair: 'खुर्ची आणि भिंत' },
    noPrefix: 'नको: ',
    skips: { floor: 'जमिनीवरील व्यायाम', squats: 'स्क्वॅट्स', lunges: 'लंजेस', pushups: 'पुश-अप्स', deadlifts: 'डेडलिफ्ट', bench: 'बेंच', rack: 'रॅक', bar: 'बारबेल', db: 'डंबेल', cable: 'केबल', machines: 'मशीन' },
  },
  'bn-IN': {
    stripTitle: 'বাংলায় আপনার ওয়ার্কআউট বলুন',
    stripSub: 'সময় ও সরঞ্জাম বলুন',
    speakBtn: 'বলুন',
    stopBtn: 'থামুন',
    showBtn: 'আমার ওয়ার্কআউট দেখান',
    startBtn: 'ওয়ার্কআউট শুরু করুন',
    watch3d: '3D-তে দেখুন',
    watchDemo: 'ভিডিও দেখুন',
    hearCue: 'নির্দেশনা শুনুন',
    changeBtn: 'বদলান',
    listening: 'শুনছি… শেষ হলে ট্যাপ করুন',
    understanding: 'আপনার অনুরোধ বুঝছি…',
    readyPrefix: 'তৈরি:',
    minUnit: 'মিনিট',
    easy: 'হালকা ব্যায়াম',
    kits: { Gym: 'জিম', Dumbbells: 'ডাম্বেল', Bodyweight: 'সরঞ্জাম ছাড়া', Chair: 'চেয়ার ও দেয়াল' },
    noPrefix: 'বাদ দিন: ',
    skips: { floor: 'মেঝের ব্যায়াম', squats: 'স্কোয়াট', lunges: 'লাঞ্জ', pushups: 'পুশ-আপ', deadlifts: 'ডেডলিফট', bench: 'বেঞ্চ', rack: 'র‍্যাক', bar: 'বারবেল', db: 'ডাম্বেল', cable: 'কেবল', machines: 'মেশিন' },
  },
  'gu-IN': {
    stripTitle: 'ગુજરાતીમાં તમારો વર્કઆઉટ કહો',
    stripSub: 'સમય અને સાધનો જણાવો',
    speakBtn: 'બોલો',
    stopBtn: 'રોકો',
    showBtn: 'મારો વર્કઆઉટ બતાવો',
    startBtn: 'વર્કઆઉટ શરૂ કરો',
    watch3d: '3D માં જુઓ',
    watchDemo: 'વીડિયો જુઓ',
    hearCue: 'સૂચના સાંભળો',
    changeBtn: 'બદલો',
    listening: 'સાંભળું છું… પૂર્ણ થાય ત્યારે ટેપ કરો',
    understanding: 'તમારી વિનંતી સમજી રહ્યો છું…',
    readyPrefix: 'તૈયાર:',
    minUnit: 'મિનિટ',
    easy: 'હળવો વ્યાયામ',
    kits: { Gym: 'જિમ', Dumbbells: 'ડમ્બેલ', Bodyweight: 'સાધનો વગર', Chair: 'ખુરશી અને દીવાલ' },
    noPrefix: 'નહીં: ',
    skips: { floor: 'ફ્લોર કસરત', squats: 'સ્ક્વોટ', lunges: 'લંજ', pushups: 'પુશ-અપ', deadlifts: 'ડેડલિફ્ટ', bench: 'બેન્ચ', rack: 'રેક', bar: 'બાર્બેલ', db: 'ડમ્બેલ', cable: 'કેબલ', machines: 'મશીન' },
  },
  'pa-IN': {
    stripTitle: 'ਪੰਜਾਬੀ ਵਿੱਚ ਆਪਣਾ ਵਰਕਆਊਟ ਦੱਸੋ',
    stripSub: 'ਸਮਾਂ ਅਤੇ ਸਾਮਾਨ ਦੱਸੋ',
    speakBtn: 'ਬੋਲੋ',
    stopBtn: 'ਰੋਕੋ',
    showBtn: 'ਮੇਰਾ ਵਰਕਆਊਟ ਦਿਖਾਓ',
    startBtn: 'ਵਰਕਆਊਟ ਸ਼ੁਰੂ ਕਰੋ',
    watch3d: '3D ਵਿੱਚ ਦੇਖੋ',
    watchDemo: 'ਵੀਡੀਓ ਦੇਖੋ',
    hearCue: 'ਹਦਾਇਤ ਸੁਣੋ',
    changeBtn: 'ਬਦਲੋ',
    listening: 'ਸੁਣ ਰਿਹਾ ਹਾਂ… ਖਤਮ ਹੋਣ ਤੇ ਟੈਪ ਕਰੋ',
    understanding: 'ਤੁਹਾਡੀ ਬੇਨਤੀ ਸਮਝ ਰਿਹਾ ਹਾਂ…',
    readyPrefix: 'ਤਿਆਰ:',
    minUnit: 'ਮਿੰਟ',
    easy: 'ਹਲਕਾ ਸੈਸ਼ਨ',
    kits: { Gym: 'ਜਿਮ', Dumbbells: 'ਡੰਬਲ', Bodyweight: 'ਬਿਨਾਂ ਸਾਮਾਨ', Chair: 'ਕੁਰਸੀ ਅਤੇ ਕੰਧ' },
    noPrefix: 'ਨਹੀਂ: ',
    skips: { floor: 'ਫਰਸ਼ ਦੀ ਕਸਰਤ', squats: 'ਸਕੁਐਟ', lunges: 'ਲੰਜ', pushups: 'ਪੁਸ਼-ਅੱਪ', deadlifts: 'ਡੈੱਡਲਿਫਟ', bench: 'ਬੈਂਚ', rack: 'ਰੈਕ', bar: 'ਬਾਰਬੈਲ', db: 'ਡੰਬਲ', cable: 'ਕੇਬਲ', machines: 'ਮਸ਼ੀਨ' },
  },
  'od-IN': {
    stripTitle: 'ଓଡ଼ିଆରେ ଆପଣଙ୍କ ବ୍ୟାୟାମ କୁହନ୍ତୁ',
    stripSub: 'ସମୟ ଏବଂ ଉପକରଣ କୁହନ୍ତୁ',
    speakBtn: 'କୁହନ୍ତୁ',
    stopBtn: 'ଅଟକନ୍ତୁ',
    showBtn: 'ମୋ ବ୍ୟାୟାମ ଦେଖାନ୍ତୁ',
    startBtn: 'ବ୍ୟାୟାମ ଆରମ୍ଭ କରନ୍ତୁ',
    watch3d: '3D ରେ ଦେଖନ୍ତୁ',
    watchDemo: 'ଭିଡିଓ ଦେଖନ୍ତୁ',
    hearCue: 'ନିର୍ଦ୍ଦେଶ ଶୁଣନ୍ତୁ',
    changeBtn: 'ବଦଳାନ୍ତୁ',
    listening: 'ଶୁଣୁଛି… ଶେଷ ହେଲେ ଟ୍ୟାପ୍ କରନ୍ତୁ',
    understanding: 'ଆପଣଙ୍କ ଅନୁରୋଧ ବୁଝୁଛି…',
    readyPrefix: 'ପ୍ରସ୍ତୁତ:',
    minUnit: 'ମିନିଟ୍',
    easy: 'ସହଜ ବ୍ୟାୟାମ',
    kits: { Gym: 'ଜିମ୍', Dumbbells: 'ଡମ୍ବେଲ୍', Bodyweight: 'ବିନା ଉପକରଣ', Chair: 'ଚେୟାର ଓ କାନ୍ଥ' },
    noPrefix: 'ନାହିଁ: ',
    skips: { floor: 'ଚଟାଣ ବ୍ୟାୟାମ', squats: 'ସ୍କ୍ୱାଟ୍', lunges: 'ଲଞ୍ଜ', pushups: 'ପୁଶ୍-ଅପ୍', deadlifts: 'ଡେଡଲିଫ୍ଟ', bench: 'ବେଞ୍ଚ', rack: 'ର୍ୟାକ୍', bar: 'ବାରବେଲ୍', db: 'ଡମ୍ବେଲ୍', cable: 'କେବୁଲ୍', machines: 'ମେସିନ୍' },
  },
}

export function voiceStrings(code) {
  return VOICE_UI[code] || VOICE_UI['en-IN']
}

const VOICE_TRY_CHIPS = {
  'en-IN': [
    {
      label: 'Chair & wall, 10 min (no floor)',
      prompt: '10 minutes, chair and wall, gentle, no floor exercises',
    },
    {
      label: '25 min dumbbells upper, skip lunges',
      prompt: '25 minutes, dumbbells, upper body, skip lunges',
    },
    {
      label: '15 min room, bodyweight only',
      prompt: '15 minutes, bodyweight only, full body',
    },
    {
      label: '35 min gym strength',
      prompt: '35 minutes, full gym, full body',
    },
  ],
  'hi-IN': [
    {
      label: '10 मिनट · कुर्सी और दीवार (फर्श नहीं)',
      prompt: '10 मिनट, कुर्सी और दीवार, हल्का, फर्श के व्यायाम नहीं',
    },
    {
      label: '25 मिनट · डंबल ऊपरी शरीर, लंज नहीं',
      prompt: '25 मिनट, डंबल, ऊपरी शरीर, लंज नहीं',
    },
    {
      label: '15 मिनट · बिना उपकरण कमरे में',
      prompt: '15 मिनट, बिना उपकरण, पूरे शरीर का व्यायाम',
    },
    {
      label: '35 मिनट · जिम स्ट्रेंथ',
      prompt: '35 मिनट, जिम, पूरे शरीर का व्यायाम',
    },
  ],
  'ml-IN': [
    {
      label: '10 മിനിറ്റ് · കസേരയും ചുവരും',
      prompt: '10 മിനിറ്റ്, കസേരയും ചുവരും, ലളിതമായ വ്യായാമം, തറയിലെ വ്യായാമം വേണ്ട',
    },
    {
      label: '25 മിനിറ്റ് · ഡംബെൽ, ലഞ്ച് വേണ്ട',
      prompt: '25 മിനിറ്റ്, ഡംബെൽ, മുകൾഭാഗം, ലഞ്ച് വേണ്ട',
    },
    {
      label: '15 മിനിറ്റ് · ഉപകരണങ്ങൾ ഇല്ലാതെ',
      prompt: '15 മിനിറ്റ്, ഉപകരണങ്ങൾ ഇല്ലാതെ, മുഴുവൻ ശരീരം',
    },
    {
      label: '35 മിനിറ്റ് · ജിം സ്ട്രെങ്ത്',
      prompt: '35 മിനിറ്റ്, ജിം, മുഴുവൻ ശരീരം',
    },
  ],
  'ta-IN': [
    {
      label: '10 நிமிடம் · நாற்காலி & சுவர்',
      prompt: '10 நிமிடங்கள், நாற்காலி மற்றும் சுவர், எளிய பயிற்சி, தரை பயிற்சி வேண்டாம்',
    },
    {
      label: '25 நிமிடம் · டம்பெல், லஞ்ச் வேண்டாம்',
      prompt: '25 நிமிடங்கள், டம்பெல், மேல் உடல், லஞ்ச் வேண்டாம்',
    },
    {
      label: '15 நிமிடம் · உபகரணம் இல்லை',
      prompt: '15 நிமிடங்கள், உபகரணம் இல்லை, முழு உடல்',
    },
    {
      label: '35 நிமிடம் · ஜிம் வலிமை',
      prompt: '35 நிமிடங்கள், ஜிம், முழு உடல்',
    },
  ],
}

const VOICE_TRY_HEADING = {
  'en-IN': 'Or try a 1-tap request:',
  'hi-IN': 'या एक टैप में आज़माएं:',
  'ml-IN': 'അല്ലെങ്കിൽ ഒറ്റ ടാപ്പിൽ പരീക്ഷിക്കൂ:',
  'ta-IN': 'அல்லது ஒரு தட்டில் முயற்சிக்கவும்:',
}

const VOICE_APPLIED_LABEL = {
  'en-IN': 'Applied constraints',
  'hi-IN': 'लागू की गई शर्तें',
  'ml-IN': 'പ്രയോഗിച്ച നിബന്ധനകൾ',
  'ta-IN': 'பயன்படுத்தப்பட்ட நிபந்தனைகள்',
}

function voiceTryChips(code) {
  return VOICE_TRY_CHIPS[code] || VOICE_TRY_CHIPS['en-IN']
}

export function buildSpokenSummary(parsed, langCode, ex = {}) {
  const ui = voiceStrings(langCode)
  const parts = []
  if (parsed.minutes) parts.push(`${parsed.minutes} ${ui.minUnit}`)
  if (parsed.kit && ui.kits[parsed.kit]) parts.push(ui.kits[parsed.kit])
  if (parsed.focus) parts.push(parsed.focus)
  if (parsed.easy) parts.push(ui.easy)
  for (const k of parsed.skip || []) {
    parts.push(ui.noPrefix + (ui.skips[k] || skips[k] || k))
  }
  for (const id of parsed.include || []) {
    if (ex[id]?.[0]) parts.push(ex[id][0])
  }
  if (!parts.length) return ''
  return `${ui.readyPrefix} ${parts.join(', ')}.`
}

export function voiceStripHTML({ lang, language, b, ic, esc, simple = false }) {
  const ui = voiceStrings(lang)
  const native = lang !== 'en-IN'
  if (simple) {
    return `<section class="voiceStrip" aria-label="Voice workout assistant">
      ${b(
        'voiceCoach',
        `<span class="vsMic">${ic('mic')}</span><span class="vsCopy"><strong lang="${esc(lang)}">${esc(ui.stripTitle)}</strong><small lang="${esc(lang)}">${esc(ui.stripSub)}${native ? ' · ' + esc(language) : ''}</small></span><span class="vsCta" lang="${esc(lang)}">${esc(ui.speakBtn)}</span>`,
        'vsButton',
      )}
    </section>`
  }
  return `<section class="voiceStrip aiStudioCard" aria-label="Sarvam AI Voice and Vision Studio">
    <div class="aiStudioTop">
      <div class="aiStudioHead">
        <span class="aiWave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
        <span class="aiBadge">SARVAM AI STUDIO · 11 LANGUAGES</span>
      </div>
      <p class="aiStudioSub">Describe a workout, talk live with your coach, or run real-person pose analysis.</p>
      <span class="vsLangs aiLangs" aria-label="11 Indian languages supported">हिन्दी · മലയാളം · தமிழ் · తెలుగు · ಕನ್ನಡ · বাংলা · +5</span>
    </div>
    <div class="aiStudioActions">
      ${b('voiceCoach', `${ic('mic')} <span lang="${esc(lang)}">${esc(ui.speakBtn)}</span>`, 'vsButton aiPrimaryBtn')}
      ${b('liveCoach', `${ic('bars')} <span>Live AI coach</span>`, 'aiGlassBtn')}
      ${b('poseStudio', `${ic('cam')} <span>Pose check</span>`, 'aiGlassBtn')}
    </div>
  </section>`
}

export function openVoiceCoach(ctx) {
  const {
    lang,
    language,
    ex,
    history,
    goals,
    coach,
    program,
    pop,
    close,
    api,
    esc,
    ic,
    b,
    applySession,
    fallbackSearch,
    openGuide,
    startSession,
    attach,
  } = ctx
  const ui = voiceStrings(lang)
  const native = lang !== 'en-IN'
  const dual = (localText, enText) =>
    native ? `<span lang="${esc(lang)}">${esc(localText)}</span> <small lang="en">(${esc(enText)})</small>` : esc(enText)

  if (!navigator.onLine) {
    pop(
      'Voice planner offline',
      '<p>Voice planning needs a connection to Sarvam. Use the manual time, equipment and focus controls on Today while offline.</p>',
    )
    return
  }

  let recorder = null
  let stream = null
  let stopTimer = null
  let tickTimer = null
  let pendingClip = null
  let timedOut = false
  let readbackAudio = null
  let readbackUrl = null
  let alive = true

  const stopHardware = () => {
    clearTimeout(stopTimer)
    clearInterval(tickTimer)
    stopTimer = null
    tickTimer = null
    if (recorder && recorder.state !== 'inactive') {
      recorder.onstop = null
      try {
        recorder.stop()
      } catch {}
    }
    recorder = null
    stream?.getTracks().forEach((tr) => tr.stop())
    stream = null
  }

  const abortRecording = (reason) => {
    const wasActive = Boolean(recorder || stream)
    timedOut = false
    pendingClip = null
    stopHardware()
    if (!alive) return
    const micBtn = document.getElementById('vcMic')
    const cancelBtn = document.getElementById('vcCancel')
    const timerEl = document.getElementById('vcTimer')
    const heldEl = document.getElementById('vcHeld')
    const goBtn = document.getElementById('vcGo')
    if (micBtn) {
      micBtn.classList.remove('recording')
      micBtn.disabled = false
      micBtn.innerHTML = `${ic('mic')} <span>${dual(ui.speakBtn, 'Speak now')}</span>`
    }
    if (cancelBtn) cancelBtn.hidden = true
    if (timerEl) {
      timerEl.hidden = true
      timerEl.textContent = ''
    }
    if (heldEl) heldEl.hidden = true
    if (goBtn) goBtn.disabled = false
    if (wasActive && reason) setErr(reason)
  }

  const onHide = () => {
    if (document.hidden && (recorder || stream)) {
      abortRecording('Recording cancelled when screen locked. Nothing was sent.')
    }
  }
  const onPageHide = () => {
    if (recorder || stream) {
      abortRecording('Recording cancelled. Nothing was sent.')
    }
  }
  document.addEventListener('visibilitychange', onHide)
  window.addEventListener('pagehide', onPageHide)

  const cleanup = () => {
    alive = false
    pendingClip = null
    timedOut = false
    document.removeEventListener('visibilitychange', onHide)
    window.removeEventListener('pagehide', onPageHide)
    stopHardware()
    if (readbackAudio) {
      readbackAudio.pause()
      readbackAudio = null
    }
    if (readbackUrl) {
      URL.revokeObjectURL(readbackUrl)
      readbackUrl = null
    }
  }
  pop(
    native ? ui.stripTitle : 'Ask GullyFit',
    `<div class="vcFlow" id="vcFlow">
      <p class="vcLead" lang="${esc(lang)}">${esc(ui.stripSub)}</p>
      <p class="vcPrivacy" id="vcPrivacy" lang="${esc(lang)}">${esc(t(lang, 'privacyNotice'))}</p>
      <div class="vcRecordRow">
        <button type="button" id="vcMic" class="primary vcMicBtn">${ic('mic')} <span>${dual(ui.speakBtn, 'Speak now')}</span></button>
        <button type="button" id="vcCancel" class="ghost" hidden lang="${esc(lang)}">${esc(t(lang, 'cancelDiscard'))}</button>
      </div>
      <div class="vcTimer" id="vcTimer" role="status" hidden></div>
      <div class="vcHeld" id="vcHeld" role="status" hidden>
        <p lang="${esc(lang)}">${esc(t(lang, 'timeoutHeld'))}</p>
        <div class="actions">
          <button type="button" id="vcSendHeld" class="primary" lang="${esc(lang)}">${esc(t(lang, 'sendHeld'))}</button>
          <button type="button" id="vcDiscardHeld" class="ghost" lang="${esc(lang)}">${esc(t(lang, 'discardHeld'))}</button>
        </div>
      </div>
      <div class="vcTryWrap">
        <small class="vcTryLabel" lang="${esc(VOICE_TRY_CHIPS[lang] ? lang : 'en-IN')}">${esc(VOICE_TRY_HEADING[lang] || VOICE_TRY_HEADING['en-IN'])}</small>
        <div class="vcTryChips" id="vcTryChips" role="group" aria-label="Example workout requests">
          ${voiceTryChips(lang)
            .map(
              (chip, idx) =>
                `<button type="button" class="vcTryChip" data-vc-try="${idx}" aria-pressed="false" lang="${esc(VOICE_TRY_CHIPS[lang] ? lang : 'en-IN')}">${esc(chip.label)}</button>`,
            )
            .join('')}
        </div>
      </div>
      <label class="vcField">Transcript (${esc(language)})
        <textarea id="vcText" maxlength="160" rows="2" placeholder="10 minutes, a chair and a wall, keep it easy, no floor exercises"></textarea>
      </label>
      <div class="vcPrimaryRow">
        <button type="button" id="vcGo" class="primary wide">${dual(ui.showBtn, 'Show my workout')}</button>
      </div>
      <div id="vcResult" class="vcResult" hidden></div>
      <details id="vcAlt" class="vcAlt">
        <summary>Other ways to enter (keyboard or voice memo)</summary>
        <div class="actions">
          <button type="button" class="ghost" id="vcType">Type with keyboard</button>
          <button type="button" class="ghost" id="vcChoose">Choose audio file</button>
        </div>
        <input id="vcClip" type="file" accept="audio/*,.m4a,.wav,.webm,.mp4" hidden>
        <p id="vcClipInfo" role="status"></p>
        <button type="button" class="primary" id="vcSendClip" hidden>Transcribe audio</button>
      </details>
    </div>`,
  )
  attach?.(cleanup)

  const el = (id) => document.getElementById(id)
  const mic = el('vcMic'),
    cancelBtn = el('vcCancel'),
    timerEl = el('vcTimer'),
    heldEl = el('vcHeld'),
    sendHeld = el('vcSendHeld'),
    discardHeld = el('vcDiscardHeld'),
    textEl = el('vcText'),
    go = el('vcGo'),
    resBox = el('vcResult'),
    err = el('err'),
    clip = el('vcClip'),
    choose = el('vcChoose'),
    sendClip = el('vcSendClip'),
    clipInfo = el('vcClipInfo'),
    tryBox = el('vcTryChips')

  const trySamples = voiceTryChips(lang)
  const setTryDisabled = (disabled) => {
    if (!tryBox) return
    tryBox.querySelectorAll('.vcTryChip').forEach((btn) => {
      btn.disabled = disabled
    })
  }
  const clearTryActive = () => {
    if (!tryBox) return
    tryBox.querySelectorAll('.vcTryChip').forEach((btn) => {
      btn.setAttribute('aria-pressed', 'false')
    })
  }

  const setErr = (msg) => {
    if (err && err.isConnected) {
      err.textContent = msg
      if (msg) err.scrollIntoView({ block: 'nearest' })
    }
  }

  async function speakSummary(summaryText) {
    const spokenVersion = requestVersion
    if (!summaryText || !alive) return
    try {
      const resp = await fetch('/api/training/speak', {
        method: 'POST',
        headers: { 'X-Gullyfit': '1', 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: summaryText.slice(0, 210), lang }),
      })
      if (!resp.ok || !alive) return
      const blob = await resp.blob()
      if (!alive || requestVersion !== spokenVersion) return
      if (readbackUrl) URL.revokeObjectURL(readbackUrl)
      readbackUrl = URL.createObjectURL(blob)
      readbackAudio = new Audio(readbackUrl)
      await readbackAudio.play().catch(() => {})
    } catch {}
  }

  let requestVersion = 0
  function invalidate() {
    requestVersion++
    resBox.hidden = true
    resBox.replaceChildren()
    if (readbackAudio) readbackAudio.pause()
  }
  textEl.addEventListener('input', () => {
    clearTryActive()
    invalidate()
  })
  if (tryBox) {
    tryBox.onclick = (e) => {
      const btn = e.target.closest('.vcTryChip')
      if (!btn || btn.disabled) return
      const sample = trySamples[Number(btn.dataset.vcTry)]
      if (!sample) return
      clearTryActive()
      btn.setAttribute('aria-pressed', 'true')
      textEl.value = sample.prompt.slice(0, textEl.maxLength)
      void runPlan(false)
    }
  }
  async function runPlan(autoSpoken = false) {
    invalidate()
    const version = requestVersion
    const query = textEl.value.trim()
    if (!query) {
      setErr('Speak or type what you want to train.')
      return
    }
    setErr('')
    go.disabled = mic.disabled = textEl.disabled = true
    setTryDisabled(true)
    go.innerHTML = `<span lang="${esc(lang)}">${esc(ui.understanding)}</span>`
    resBox.hidden = true
    try {
      let parsed = null
      try {
        parsed = await api('training/compose', { text: query })
      } catch (err) {
        if (/excluded|clarify|one duration between/i.test(err.message)) throw err
        parsed = null
      }
      if (!alive || !resBox.isConnected) return

      if (version !== requestVersion || query !== textEl.value.trim()) return
      if (parsed && Object.keys(parsed).length) {
        const activeGuards = readGuards()
        const guardAvoid = [...avoidIdsFromGuards(activeGuards)]
        const mergedSkip = [...new Set([...(parsed.skip || []), ...(activeGuards.noFloor ? ['floor'] : [])])]
        const mergedAvoid = [...new Set([...(parsed.avoid || []), ...guardAvoid])]
        const draftReq = {
          minutes: parsed.minutes || 15,
          kit: parsed.kit || (activeGuards.nearSupport ? 'Chair' : 'Bodyweight'),
          focus: parsed.focus || 'Full',
          easy: parsed.easy ?? false,
          include: parsed.include || [],
          avoid: mergedAvoid,
          skip: mergedSkip,
          rest: 60,
          turn: 0,
        }
        const built = buildSession(draftReq, { ex, history, goals, coach, program })
        const summaryText = buildSpokenSummary(
          {
            ...parsed,
            minutes: draftReq.minutes,
            kit: draftReq.kit,
            focus: parsed.focus || (draftReq.focus !== 'Full' ? draftReq.focus : undefined),
            skip: mergedSkip,
          },
          lang,
          ex,
        )


        if (!built.error && built.lines.length) {
          if (autoSpoken && summaryText) void speakSummary(summaryText)
          const firstId = built.lines[0][0]
          const firstMove = ex[firstId]
          const is3d = !firstMove[4] && !firstMove.personal
          const chips = [
            `${draftReq.minutes} ${ui.minUnit}`,
            ui.kits[draftReq.kit] || kitTitles[draftReq.kit] || draftReq.kit,
            parsed.focus || draftReq.focus,
            draftReq.easy ? ui.easy : '',
            ...mergedSkip.map((k) => ui.noPrefix + (ui.skips[k] || skips[k] || k)),
            ...(draftReq.include || []).map((id) => (ex[id]?.[0] ? '+ ' + ex[id][0] : '')),
          ].filter(Boolean)
          const appliedHeading = VOICE_APPLIED_LABEL[lang] || VOICE_APPLIED_LABEL['en-IN']
          const guardNote =
            guardAvoid.length || (activeGuards.noFloor && !(parsed.skip || []).includes('floor'))
              ? 'Comfort guards also active.'
              : ''

          resBox.hidden = false
          resBox.innerHTML = `
            <div class="vcSummary">
              <div class="vcAppliedHead">
                <small class="mono" lang="${esc(VOICE_APPLIED_LABEL[lang] ? lang : 'en-IN')}">${esc(appliedHeading)}</small>
                ${summaryText ? `<small class="vcAppliedNote" lang="${esc(lang)}">${esc(summaryText)}${guardNote ? ' ' + esc(guardNote) : ''}</small>` : ''}
              </div>
              <div class="vcChips">${chips.map((c) => `<span lang="${esc(lang)}">${esc(c)}</span>`).join('')}</div>
              <div class="vcFirst">
                <img class="${is3d ? 'stillArt' : ''}" src="${firstMove[4] ? '/demos/' + firstId + '.jpg' : still(firstId)}" alt="">
                <div>
                  <strong lang="en">${esc(built.title)}</strong>
                  <small>${esc(t(lang, 'session'))} · ${built.lines.length} · ~${Math.ceil(built.seconds / 60)} min · <span lang="en">${esc(firstMove[0])}</span></small>
                </div>
                ${is3d ? '<span class="badge3d">3D</span>' : ''}
              </div>
              <div class="vcActions">
                <button type="button" id="vcStart" class="primary wide">${dual(ui.startBtn, 'Start workout')}</button>
                <button type="button" id="vcInspectFirst" class="ghost wide">${is3d ? dual(ui.watch3d, 'Watch in 3D') : dual(ui.watchDemo, 'Watch demo')} · ${esc(firstMove[0])}</button>
                <button type="button" id="vcOpenPlanner" class="link wide">${dual(ui.changeBtn, 'Review & customize plan')}</button>
              </div>
            </div>`

          el('vcStart').onclick = async () => {
            cleanup()
            close()
            await startSession(built)
          }
          el('vcInspectFirst').onclick = () => {
            applySession(draftReq)
            cleanup()
            openGuide(firstId)
          }
          el('vcOpenPlanner').onclick = () => {
            cleanup()
            close()
            applySession(draftReq, true)
          }
          resBox.scrollIntoView({ block: 'nearest' })
          return
        }
      }

      if (parsed && Object.keys(parsed).length) {
        setErr('No workout fits all of these choices. Edit the request to try again.')
        return
      }
      // Clean fallback: semantic library search when the user didn't give structured session constraints
      const { ids } = await api('training/search', { text: query })
      if (!alive || !resBox.isConnected || version !== requestVersion) return
      cleanup()
      close()
      fallbackSearch(ids)
    } catch (e) {
      if (alive) setErr(e.message || 'Could not understand that request. Try mentioning time and equipment.')
    } finally {
      if (alive && go.isConnected) {
        go.disabled = mic.disabled = textEl.disabled = false
        setTryDisabled(false)
        go.innerHTML = dual(ui.showBtn, 'Show my workout')
      }
    }
  }

  go.onclick = () => void runPlan(false)

  async function transcribeBlob(blob) {
    if (!alive || !textEl.isConnected) return
    invalidate()
    const voiceVersion = requestVersion
    mic.disabled = go.disabled = true
    mic.innerHTML = `${ic('mic')} <span>Transcribing…</span>`
    try {
      if (!blob || blob.size <= 100) throw Error('No audio captured. Try again or type below.')
      const reply = await api('hear?lang=' + lang, blob)
      if (!alive || !textEl.isConnected) return
      if (voiceVersion !== requestVersion) {
        mic.disabled = go.disabled = false
        mic.innerHTML = `${ic('mic')} <span>${dual(ui.speakBtn, 'Speak now')}</span>`
        return
      }
      const transcript = (reply.text || '').trim()
      if (!transcript) throw Error('No clear speech heard. Try again.')
      textEl.value = transcript.slice(0, textEl.maxLength)
      mic.disabled = go.disabled = false
      mic.innerHTML = `${ic('mic')} <span>${dual(ui.speakBtn, 'Speak again')}</span>`
      await runPlan(true)
    } catch (e) {
      if (alive && mic.isConnected) {
        setErr(e.message)
        mic.disabled = go.disabled = false
        mic.innerHTML = `${ic('mic')} <span>${dual(ui.speakBtn, 'Speak now')}</span>`
      }
    }
  }

  cancelBtn.onclick = () => abortRecording('Recording discarded. Nothing was sent.')
  discardHeld.onclick = () => {
    pendingClip = null
    heldEl.hidden = true
    setErr('Recording discarded. Nothing was sent.')
  }
  sendHeld.onclick = async () => {
    const clipToSend = pendingClip
    pendingClip = null
    heldEl.hidden = true
    if (clipToSend) await transcribeBlob(clipToSend)
  }

  mic.onclick = async () => {
    if (recorder && recorder.state === 'recording') {
      timedOut = false
      recorder.stop()
      return
    }
    invalidate()
    pendingClip = null
    heldEl.hidden = true
    setErr('')
    const mime = audioFormat()
    if (!mime || !navigator.mediaDevices?.getUserMedia) {
      el('vcAlt').open = true
      setErr(mediaHelp(null) + ' You can type or choose a voice memo below.')
      return
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch (error) {
      el('vcAlt').open = true
      setErr(mediaHelp(error) + ' You can type or choose a voice memo below.')
      return
    }
    if (!alive || !textEl.isConnected || document.hidden) {
      stream.getTracks().forEach((tr) => tr.stop())
      stream = null
      return
    }
    const parts = []
    timedOut = false
    recorder = new MediaRecorder(stream, { mimeType: mime })
    recorder.ondataavailable = (e) => parts.push(e.data)
    recorder.onerror = (ev) => {
      abortRecording(mediaHelp(ev.error))
      el('vcAlt').open = true
    }
    recorder.onstop = async () => {
      const wasTimeout = timedOut
      timedOut = false
      clearTimeout(stopTimer)
      clearInterval(tickTimer)
      stopTimer = null
      tickTimer = null
      stream?.getTracks().forEach((tr) => tr.stop())
      stream = null
      recorder = null
      if (!alive || !textEl.isConnected) return
      mic.classList.remove('recording')
      cancelBtn.hidden = true
      timerEl.hidden = true
      const blob = new Blob(parts, { type: mime })
      if (wasTimeout) {
        // Never silently upload audio captured up to the 15s cap; hold locally for explicit tap.
        pendingClip = blob
        heldEl.hidden = false
        mic.disabled = go.disabled = false
        mic.innerHTML = `${ic('mic')} <span>${dual(ui.speakBtn, 'Speak now')}</span>`
        return
      }
      await transcribeBlob(blob)
    }
    recorder.start()
    mic.classList.add('recording')
    mic.innerHTML = `${ic('mic')} <span>${dual(ui.stopBtn, 'Done & send')}</span>`
    cancelBtn.hidden = false
    timerEl.hidden = false
    const startedAt = performance.now()
    const paintClock = () => {
      const sec = Math.min(15, Math.floor((performance.now() - startedAt) / 1000))
      timerEl.textContent = `Recording · ${sec} / 15s`
    }
    paintClock()
    tickTimer = setInterval(paintClock, 250)
    setErr('')
    stopTimer = setTimeout(() => {
      if (recorder?.state === 'recording') {
        timedOut = true
        recorder.stop()
      }
    }, 15000)
  }

  el('vcType').onclick = () => textEl.focus()
  choose.onclick = () => clip.click()
  clip.onchange = () => {
    invalidate()
    const f = clip.files[0]
    sendClip.hidden = !f
    clipInfo.textContent = f ? 'Ready to transcribe: ' + f.name : ''
  }
  sendClip.onclick = async () => {
    const f = clip.files[0]
    if (!f) return
    invalidate()
    const fileVersion = requestVersion
    sendClip.disabled = choose.disabled = mic.disabled = go.disabled = true
    clipInfo.textContent = 'Checking audio…'
    setErr('')
    try {
      const samples = await decode(f)
      if (samples.length > 15 * hz) throw Error('Choose a clip up to 15 seconds long.')
      clipInfo.textContent = 'Transcribing…'
      const reply = await api('hear?lang=' + lang, wave(samples, 0, samples.length / hz))
      if (!alive || !textEl.isConnected || fileVersion !== requestVersion) return
      invalidate()
      textEl.value = (reply.text || '').trim().slice(0, textEl.maxLength)
      clip.value = ''
      sendClip.hidden = true
      el('vcAlt').open = false
      await runPlan(true)
    } catch (e) {
      if (alive) setErr(e.message || 'Could not read audio clip.')
    } finally {
      if (alive) {
        clipInfo.textContent = ''
        sendClip.disabled = choose.disabled = mic.disabled = go.disabled = false
      }
    }
  }
}
