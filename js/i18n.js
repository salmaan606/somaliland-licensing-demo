// Somali / English switch. English is written in the templates; this file swaps
// on-screen text for Somali when the visitor picks "SO". The Somali wording is a
// first draft and should be checked by a native speaker before any real use.

const LANG = (() => { try { return localStorage.getItem('sl-lang') === 'so' ? 'so' : 'en'; } catch (e) { return 'en'; } })();
document.documentElement.lang = LANG;

const SO_MONTHS = ['Janaayo', 'Febraayo', 'Maarso', 'Abriil', 'Maajo', 'Juun', 'Luulyo', 'Ogost', 'Sebtembar', 'Oktoobar', 'Nofembar', 'Diseembar'];
const SO_MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Abr', 'Maj', 'Jun', 'Luu', 'Ogo', 'Seb', 'Okt', 'Nof', 'Dis'];
const EN_MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Exact text (whitespace collapsed) → Somali.
const SO = {
  // Chrome, demo bar, navigation
  'Demo': 'Tijaabo',
  'Concept prototype for discussion, not an official government service. All names, fees and data are fictional.': 'Nooc tijaabo ah oo looga doodayo, maaha adeeg rasmi ah oo dawladeed. Magacyada, khidmadaha iyo xogta oo dhan waa male-awaal.',
  'Reset demo': 'Dib u bilow tijaabada',
  'Somaliland e-Business & Licensing': 'Ganacsiga iyo Ruqsadaha Elektaroonigga ah ee Somaliland',
  'Somaliland e-Business & Licensing (Concept Demo)': 'Ganacsiga iyo Ruqsadaha Somaliland (Tijaabo)',
  'Registration · Municipality × Ministry': 'Diiwaangelin · Dawladda Hoose × Wasaaradda',
  'Management · Municipality × Ministry': 'Maamul · Dawladda Hoose × Wasaaradda',
  'Municipality × Ministry · one licensing service': 'Dawladda Hoose × Wasaaradda · hal adeeg oo ruqsad',
  'Apply': 'Codso',
  'Track & renew': 'Raadi oo cusboonaysii',
  'Check a licence': 'Hubi ruqsad',
  'Field App': 'App-ka Goobta',
  'Management': 'Maamulka',
  'Registration': 'Diiwaangelinta',
  '· concept demo of a joint Municipality and Ministry service.': '· tijaabo fikradeed oo adeeg wadaag ah oo Dawladda Hoose iyo Wasaaradda.',
  'Not an official service. Fees, names and records are examples.': 'Maaha adeeg rasmi ah. Khidmadaha, magacyada iyo diiwaannadu waa tusaalayaal.',
  'Switch light or dark mode': 'Beddel iftiinka ama mugdiga',
  'Light / dark mode': 'Iftiin / mugdi',
  'Switch role': 'Beddel doorka',
  'Viewing as': 'Waxaad u eegaysaa sida',
  'Close': 'Xir',
  'Loading…': 'Waa la soo rarayaa…',
  'Try again': 'Isku day mar kale',
  'Demo data reset.': 'Xogta tijaabada dib ayaa loo bilaabay.',
  'Reset the shared demo data to the starting point? This affects everyone viewing the demo.': 'Ma dib u celinaysaa xogta tijaabada wadaagga ah sidii ay ahayd bilowgii? Tani waxay saamaynaysaa qof kasta oo daawanaya tijaabada.',
  'Couldn\'t switch.': 'Lama beddeli karin.',
  'Not saved.': 'Lama kaydin.',
  'Nothing here.': 'Halkan waxba ma yaallaan.',
  'View all →': 'Eeg dhammaan →',
  'Open': 'Fur',
  'Print': 'Daabac',
  'Share': 'La wadaag',
  'Check': 'Hubi',
  'Find': 'Raadi',
  'Current': 'Hadda',
  'You': 'Adiga',

  // Roles and apps
  'Business owner': 'Milkiilaha ganacsiga',
  'Evaluator': 'Qiimeeye',
  'Field supervisor': 'Kormeeraha goobta',
  'Municipality clerk': 'Karraaniga Dawladda Hoose',
  'Municipality officer': 'Sarkaalka Dawladda Hoose',
  'Municipality director': 'Agaasimaha Dawladda Hoose',
  'Ministry officer': 'Sarkaalka Wasaaradda',
  'Ministry director': 'Agaasimaha Wasaaradda',
  'System admin': 'Maamulaha nidaamka',
  'Apply, track, pay and print your licence': 'Codso, la soco, bixi oo daabac ruqsaddaada',
  'Grade new businesses with the checklist': 'Ku qiimee ganacsiyada cusub liiska hubinta',
  'Assign work and review grade changes': 'Qaybi shaqada oo dib u eeg beddelka darajooyinka',
  'Desk: enter applications, take cash': 'Miiska: geli codsiyada, qaado lacag caddaan ah',
  'Applications, renewals, reminders': 'Codsiyada, cusboonaysiinta, xusuusinta',
  'Everything, plus fee settings': 'Wax walba, iyo dejinta khidmadaha',
  'Read-only figures and register': 'Tirooyinka iyo diiwaanka (akhris kaliya)',
  'Figures, plus the revenue split': 'Tirooyinka, iyo qaybinta dakhliga',
  'Adds staff and sets their level': 'Ku dar shaqaale oo deji heerkooda',
  'For the public and business owners': 'Dadweynaha iyo milkiilayaasha ganacsiga',
  'For the municipality and the ministry': 'Dawladda Hoose iyo Wasaaradda',
  'Try any role in one click': 'Isku day door kasta hal gujin',
  'No password needed. Each opens the right app: Registration, the Field App or Management.': 'Furaha sirta ah looma baahna. Mid kastaa wuxuu furayaa app-ka saxda ah: Diiwaangelinta, App-ka Goobta ama Maamulka.',
  'Real staff accounts sign in at': 'Akoonnada shaqaalaha dhabta ah waxay ka galaan',
  'the sign-in page': 'bogga galitaanka',
  'You\'re signed in as': 'Waxaad ku gashay sida',
  '. Pick a staff role below, or': '. Hoos ka dooro door shaqaale, ama',
  'sign in with a staff account': 'ku gal akoon shaqaale',
  'municipality and ministry staff': 'shaqaalaha Dawladda Hoose iyo Wasaaradda',
  'Signed in as': 'Waxaad ku gashay sida',

  // Login
  'Sign in · Somaliland e-Business & Licensing (Demo)': 'Gal · Ganacsiga iyo Ruqsadaha Somaliland (Tijaabo)',
  'Staff sign-in': 'Galitaanka shaqaalaha',
  'For municipality, ministry and field staff. Business owners don\'t need an account to apply.': 'Shaqaalaha Dawladda Hoose, Wasaaradda iyo goobta. Milkiilayaasha ganacsigu uma baahna akoon si ay u codsadaan.',
  'Email': 'Iimayl',
  'Password': 'Furaha sirta ah',
  'Sign in': 'Gal',
  'Staff accounts are created by the system admin.': 'Akoonnada shaqaalaha waxaa sameeya maamulaha nidaamka.',
  'Demo accounts': 'Akoonnada tijaabada',
  'Demo accounts: one click signs in as that role and opens its app. No passwords.': 'Akoonnada tijaabada: hal gujin ayaad ku galaysaa doorkaas oo app-kiisa ayaa furmaya. Furayaal sir ah ma jiraan.',
  'In this demo every visitor gets a temporary account. Real staff accounts are created by the admin and sign in with email and password.': 'Tijaabadan booqde kastaa wuxuu helayaa akoon ku meel gaar ah. Akoonnada shaqaalaha dhabta ah waxaa sameeya maamulaha, waxayna ku galaan iimayl iyo furaha sirta ah.',

  // Home
  'Register and license your business': 'Diiwaangeli oo ruqsad u qaado ganacsigaaga',
  'online.': 'khadka.',
  'Apply from your phone, have your business graded by an evaluator, pay with Zaad or eDahab, and get a licence anyone can check with a QR code.': 'Ka codso telefoonkaaga, qiimeeye ha qiimeeyo ganacsigaaga, ku bixi Zaad ama eDahab, oo hel ruqsad qof walba ku hubin karo koodka QR.',
  'Start now': 'Hadda bilow',
  'Track or renew': 'Raadi ama cusboonaysii',
  'Licence applications': 'Codsiyada ruqsadda',
  'this month': 'bishan',
  'Usually 2–3 working days from application to licence.': 'Caadi ahaan 2–3 maalmood oo shaqo laga bilaabo codsiga ilaa ruqsadda.',
  'How it works': 'Sida ay u shaqayso',
  'Four steps. The same as today, now online.': 'Afar tallaabo. Sidii maanta oo kale, hadda khadka.',
  'Online or at the municipality desk. Your business name is checked instantly.': 'Khadka ama miiska Dawladda Hoose. Magaca ganacsigaaga isla markiiba waa la hubiyaa.',
  'An evaluator visits and grades the business A–D with a recorded checklist.': 'Qiimeeye ayaa booqanaya oo ganacsiga ku qiimaynaya A–D, isagoo isticmaalaya liis hubin oo la diiwaangeliyay.',
  'Zaad, eDahab or cash at the desk. Every payment gets an official receipt.': 'Zaad, eDahab ama lacag caddaan ah miiska. Lacag bixin kastaa waxay helaysaa rasiid rasmi ah.',
  'A licence with a QR code, renewed every year with SMS reminders.': 'Ruqsad leh koodka QR, sannad walba la cusboonaysiiyo oo leh xusuusin SMS ah.',
  'Evaluation visit': 'Booqashada qiimaynta',
  'Pay the fee': 'Bixi khidmadda',
  'Get your licence': 'Hel ruqsaddaada',
  'Annual fees': 'Khidmadaha sanadlaha ah',
  'Published fees, no surprises': 'Khidmado la daabacay, lama yaabin',
  'Example fees for this demo. The government sets the real amounts in the dashboard.': 'Khidmado tusaale ah oo tijaabadan. Dawladdu waxay xaddidaysaa qadarka dhabta ah.',
  'Grade': 'Darajo',
  'Public check': 'Hubin dadweyne',
  'Is this business licensed?': 'Ganacsigan ma leeyahay ruqsad?',
  'Customers, banks, NGOs and suppliers can check any licence in seconds.': 'Macaamiisha, bangiyada, hay\'adaha iyo alaab-qeybiyayaashu waxay ku hubin karaan ruqsad kasta ilbiriqsiyo gudahood.',
  'Try': 'Isku day',
  'Customers, banks, NGOs and suppliers can check any licence in seconds. Try': 'Macaamiisha, bangiyada, hay\'adaha iyo alaab-qeybiyayaashu waxay ku hubin karaan ruqsad kasta ilbiriqsiyo gudahood. Isku day',
  'or an expired one,': 'ama mid dhacay,',
  'Verify': 'Hubi',
  'For business owners': 'Milkiilayaasha ganacsiga',
  'Know your fee before you apply': 'Ogow khidmaddaada intaadan codsan',
  'Fee estimator': 'Qiyaasaha khidmadda',
  'Answer four questions to see your likely grade and yearly fee. The evaluator confirms the final grade when they visit.': 'Ka jawaab afar su\'aalood si aad u aragto darajadaada iyo khidmadda sanadlaha ah ee suurtagalka ah. Qiimeeyuhu wuxuu xaqiijinayaa darajada kama dambaysta ah marka uu booqdo.',
  'Answer all four to see your estimate.': 'Ka jawaab afarta oo dhan si aad u aragto qiyaastaada.',
  'Likely grade': 'Darajada la filayo',
  'Estimated yearly fee': 'Khidmadda sanadlaha ah ee la qiyaasay',
  'Apply with these answers →': 'Ku codso jawaabahan →',
  'Business type': 'Nooca ganacsiga',

  // Checklist, sectors
  'Size of the premises': 'Baaxadda goobta',
  'Small kiosk': 'Kiosk yar',
  'One room': 'Hal qol',
  'Several rooms': 'Dhowr qol',
  'Large / multi-floor': 'Weyn / dabaqyo badan',
  'Location': 'Goobta',
  'Side street': 'Waddo hoose',
  'Neighbourhood road': 'Waddada xaafadda',
  'Main road': 'Waddada weyn',
  'Central market': 'Suuqa dhexe',
  'Number of staff': 'Tirada shaqaalaha',
  'Stock & equipment': 'Alaabta iyo qalabka',
  'Low': 'Hoose',
  'Medium': 'Dhexdhexaad',
  'High': 'Sare',
  'Very high': 'Aad u sare',
  'Retail shop': 'Dukaan tafaariiq',
  'Food & restaurant': 'Cunto iyo maqaayad',
  'Services': 'Adeegyo',
  'Pharmacy & health': 'Farmashiye iyo caafimaad',
  'Wholesale & industry': 'Jumlad iyo warshado',

  // Apply
  'Apply for a business licence': 'Codso ruqsad ganacsi',
  'Takes about 3 minutes. We only ask for what the evaluator and the licence need.': 'Waxay qaadanaysaa ilaa 3 daqiiqo. Waxaan kaliya weydiinaynaa waxa qiimeeyaha iyo ruqsaddu u baahan yihiin.',
  'Business name': 'Magaca ganacsiga',
  'This name is available.': 'Magacan waa la heli karaa.',
  'The name check is free. Your name is held for 30 days while your application is processed.': 'Hubinta magacu waa bilaash. Magacaaga waa laguu hayaa 30 maalmood inta codsigaaga la shaqaynayo.',
  'District': 'Degmada',
  'Address or landmark': 'Cinwaanka ama calaamad',
  'Your business address or a nearby landmark': 'Cinwaanka ganacsigaaga ama calaamad u dhow',
  'Owner\'s full name': 'Magaca buuxa ee milkiilaha',
  'Phone (Zaad / eDahab)': 'Telefoon (Zaad / eDahab)',
  'Phone number': 'Lambarka telefoonka',
  'Submit application': 'Gudbi codsiga',
  'Submitting…': 'Waa la gudbinayaa…',
  'Before you start, you\'ll need': 'Intaadan bilaabin, waxaad u baahan doontaa',
  'Your ID card': 'Kaarka aqoonsigaaga',
  'A phone number with Zaad or eDahab': 'Lambar telefoon oo leh Zaad ama eDahab',
  'Step by step': 'Tallaabo tallaabo',
  'Application submitted': 'Codsiga waa la gudbiyay',
  'Application received': 'Codsiga waa la helay',
  'Sent to the owner by SMS. Next, an evaluator visits the business and records its grade.': 'Milkiilaha waxaa loo diray SMS. Marka xigta, qiimeeye ayaa booqanaya ganacsiga oo diiwaangelinaya darajadiisa.',
  'Your tracking number': 'Lambarkaaga raadraaca',
  'Track application': 'Raadi codsiga',
  'Demo: continue as the evaluator →': 'Tijaabo: ku sii wad sida qiimeeyaha →',
  'e.g. Iftin Bakery': 'tus. Iftin Bakery',
  'e.g. Near the main market': 'tus. Suuqa weyn agtiisa',
  'e.g. APP-26101 or HGL-2026-0105': 'tus. APP-26101 ama HGL-2026-0105',

  // Track, pay, licence
  'Track, pay or renew': 'Raadi, bixi ama cusboonaysii',
  'Enter your application number or licence number.': 'Geli lambarka codsigaaga ama lambarka ruqsaddaada.',
  'No application or licence found for': 'Lama helin codsi ama ruqsad loogu talagalay',
  'Waiting for an evaluator to visit.': 'Waxaa la sugayaa in qiimeeye booqdo.',
  'Graded': 'La qiimeeyay',
  'Evaluated and graded': 'La qiimeeyay oo darajo la siiyay',
  'Fee paid': 'Khidmadda waa la bixiyay',
  'Licence issued': 'Ruqsadda waa la bixiyay',
  'Pay your licence fee': 'Bixi khidmadda ruqsaddaada',
  'Renew your licence': 'Cusboonaysii ruqsaddaada',
  'Renew now': 'Hadda cusboonaysii',
  'Renew': 'Cusboonaysii',
  'Yearly fee': 'Khidmadda sanadlaha ah',
  'Cash at desk': 'Lacag caddaan ah miiska',
  'Demo only: no real payment is made.': 'Tijaabo kaliya: lacag dhab ah lama bixinayo.',
  'Payment request sent': 'Codsiga lacag bixinta waa la diray',
  'Recording cash payment…': 'Waa la diiwaangelinayaa lacagta caddaanka ah…',
  'The desk officer confirms the cash and the system issues a digital receipt.': 'Sarkaalka miisku wuxuu xaqiijinayaa lacagta caddaanka ah, nidaamkuna wuxuu bixinayaa rasiid dhijitaal ah.',
  'Payment confirmed': 'Lacag bixinta waa la xaqiijiyay',
  'Payment not made': 'Lacag lama bixin',
  'Receipt': 'Rasiid',
  'View licence': 'Eeg ruqsadda',
  'View current licence': 'Eeg ruqsadda hadda',
  'Your licence': 'Ruqsaddaada',
  'Licence valid until': 'Ruqsaddu way ansax tahay ilaa',
  'Licence valid': 'Ruqsad ansax ah',
  'Display this licence at your premises. Anyone can scan the QR code to check it is genuine and current.': 'Ruqsaddan ku dheji goobtaada. Qof kastaa wuxuu iskaan gareyn karaa koodka QR si uu u hubiyo inay tahay mid dhab ah oo socota.',
  'Business licence': 'Ruqsadda ganacsiga',
  'Approved': 'La ansixiyay',
  'Expired': 'Dhacay',
  'Valid': 'Ansax',
  'Expires soon': 'Dhawaan dhacaya',
  'Awaiting evaluation': 'Sugaya qiimayn',
  'Awaiting payment': 'Sugaya lacag bixin',
  'Type': 'Nooca',
  'Owner': 'Milkiilaha',
  'Address': 'Cinwaanka',
  'Valid from': 'Ansax laga bilaabo',
  'Fee': 'Khidmad',
  'Paid': 'La bixiyay',
  'Unpaid': 'Lama bixin',
  'Issued jointly by the Municipality and the Ministry · Demo, not a valid licence': 'Waxaa si wadajir ah u bixiyay Dawladda Hoose iyo Wasaaradda · Tijaabo, maaha ruqsad ansax ah',
  'Licence number or business name': 'Lambarka ruqsadda ama magaca ganacsiga',
  'Scanning the QR code on a licence opens this page. Owner phone numbers and payments are never shown.': 'Iskaan gareynta koodka QR ee ruqsadda waxay furaysaa boggan. Lambarrada telefoonka milkiilaha iyo lacag bixinta weligood lama muujiyo.',
  'Licence not found.': 'Ruqsadda lama helin.',
  'Not licensed yet: application in progress.': 'Weli ruqsad ma haysto: codsigu wuu socdaa.',
  'No business found for': 'Lama helin ganacsi loogu talagalay',
  '. If a business shows a licence that isn\'t listed here, it may be fake.': '. Haddii ganacsi muujiyo ruqsad aan halkan ku qornayn, waxay noqon kartaa been abuur.',
  'Verification page': 'Bogga hubinta',
  'Owed': 'Lagu leeyahay',
  'Status': 'Xaaladda',
  'Name': 'Magaca',
  'Licence': 'Ruqsad',
  'Licence no.': 'Lambarka ruqsadda',
  'New licence': 'Ruqsad cusub',
  'Next renewal': 'Cusboonaysiinta xigta',
  'Date': 'Taariikhda',
  'Amount': 'Qadarka',
  'Method': 'Habka',
  'Expiry': 'Dhicitaanka',
  'Due in 30 days': 'Waqtigiisu waa 30 maalmood gudahood',
  'Approved · 12 months': 'La ansixiyay · 12 bilood',
  'Submitted · 12 months': 'La gudbiyay · 12 bilood',
  'Business': 'Ganacsiga',
  'Businesses on record': 'Ganacsiyada diiwaangashan',
  'Active licences': 'Ruqsadaha socda',
  'Average approval': 'Celceliska ansixinta',
  'Fees collected': 'Khidmadaha la ururiyay',
  'Since': 'Tan iyo',
  'Demo: see it as the owner →': 'Tijaabo: u eeg sida milkiilaha →',
  'Demo: see it as the owner (pay) →': 'Tijaabo: u eeg sida milkiilaha (bixi) →',
  'Demo: review it as the supervisor →': 'Tijaabo: dib u eeg sida kormeeraha →',
  'Demo: open the Field App →': 'Tijaabo: fur App-ka Goobta →',
  'Demo: open it in the Field App as the evaluator →': 'Tijaabo: ku fur App-ka Goobta sida qiimeeyaha →',
  'Demo: opens the Field App as the evaluator': 'Tijaabo: waxay u furaysaa App-ka Goobta sida qiimeeyaha',

  // Field App
  'Field App · Somaliland e-Business & Licensing (Demo)': 'App-ka Goobta · Ganacsiga iyo Ruqsadaha Somaliland (Tijaabo)',
  'To evaluate': 'In la qiimeeyo',
  'Evaluations': 'Qiimaynta',
  'Review': 'Dib u eegis',
  'Evaluate': 'Qiimee',
  'Evaluate business': 'Qiimee ganacsiga',
  'Back to list': 'Ku noqo liiska',
  'Answer all 4 questions to see the suggested grade.': 'Ka jawaab 4-ta su\'aalood oo dhan si aad u aragto darajada la soo jeediyay.',
  'Final grade': 'Darajada kama dambaysta ah',
  'Reason for changing the suggested grade': 'Sababta loo beddelay darajada la soo jeediyay',
  'Photos of the premises': 'Sawirrada goobta',
  '+ Add photo': '+ Ku dar sawir',
  'Getting GPS location…': 'Waa la helayaa goobta GPS…',
  'Submit evaluation': 'Gudbi qiimaynta',
  'Evaluation submitted': 'Qiimaynta waa la gudbiyay',
  'Every evaluation saves the checklist, photos, GPS, time and your name': 'Qiimayn kastaa waxay kaydisaa liiska hubinta, sawirrada, GPS, waqtiga iyo magacaaga',
  'Works offline: changes are kept on the phone and sent when signal returns': 'Wuxuu shaqeeyaa internet la\'aan: isbeddellada waxaa lagu hayaa telefoonka waxaana la diraa marka shabakaddu soo noqoto',
  'Install it: open this page on the phone and choose "Add to Home screen"': 'Ku rakib: boggan ku fur telefoonka oo dooro "Ku dar shaashadda hore"',
  'Add to Home screen': 'Ku dar shaashadda hore',
  'Saved on the phone. It syncs when you are back online.': 'Telefoonka ayaa lagu kaydiyay. Wuu is waafajin doonaa marka aad internet-ka ku soo noqoto.',
  'Sends automatically when you are back online': 'Si toos ah ayuu u diri doonaa marka aad internet-ka ku soo noqoto',
  'Offline: showing the data saved on this phone.': 'Internet ma jiro: waxaa la muujinayaa xogta lagu kaydiyay telefoonkan.',
  '● Synced': '● La waafajiyay',
  '● Offline': '● Internet ma jiro',
  'Assign applications to evaluators and review every grade that differs from the checklist.': 'U qaybi codsiyada qiimeeyayaasha oo dib u eeg darajo kasta oo ka duwan liiska hubinta.',
  'No grade changes waiting.': 'Ma jiraan beddel darajo oo sugaya.',
  'Nothing to assign.': 'Wax la qaybiyo ma jiraan.',
  'Unassigned': 'Aan la qaybin',
  'Unassigned.': 'Aan la qaybin.',
  'Accept': 'Aqbal',
  'Reject': 'Diid',
  'Grade accepted. Owner notified by SMS.': 'Darajada waa la aqbalay. Milkiilaha waxaa loogu sheegay SMS.',
  'Changed back to the suggested grade.': 'Waxaa loo celiyay darajadii la soo jeediyay.',
  'Changed suggested grade': 'Waa la beddelay darajadii la soo jeediyay',
  'All done. New applications appear here automatically.': 'Dhammaan waa la dhammeeyay. Codsiyada cusubi si toos ah ayay halkan uga soo muuqanayaan.',
  'Not found': 'Lama helin',
  'Valid until': 'Ansax ilaa',
  'One change was refused:': 'Hal isbeddel waa la diiday:',
  'Result': 'Natiijada',

  // Name reservation
  'Reserve a name': 'Xajiso magac',
  'Reserve a business name': 'Xajiso magac ganacsi',
  'Business name': 'Magaca ganacsiga',
  'Check that your name is free and hold it for 30 days while you prepare your licence application.': 'Hubi in magacaagu bannaan yahay oo xajiso 30 maalmood inta aad diyaarinayso codsiga ruqsaddaada.',
  'Check that your name is free and hold it for 30 days while you prepare your application.': 'Hubi in magacaagu bannaan yahay oo xajiso 30 maalmood inta aad diyaarinayso codsigaaga.',
  'The name check is free. Reserving costs': 'Hubinta magacu waa bilaash. Xajisashadu waxay ku kacaysaa',
  ', and the name is held for 30 days once paid.': ', magacana waa laguu hayaa 30 maalmood marka lacagta la bixiyo.',
  'Reserve this name': 'Xajiso magacan',
  'Your reserved names': 'Magacyada aad xajisatay',
  'Reference': 'Tixraac',
  'Held until': 'Waa la hayaa ilaa',
  'Check the name': 'Hubi magaca',
  'Reserve it': 'Xajiso',
  'Held for 30 days': 'Waa la hayaa 30 maalmood',
  'Reservation fee:': 'Khidmadda xajinta:',
  'Reservation fee': 'Khidmadda xajinta',
  '. Use the name for your licence application within 30 days.': '. Magaca u isticmaal codsiga ruqsaddaada 30 maalmood gudahood.',
  'Business name': 'Magaca ganacsiga',
  'Pay the reservation fee': 'Bixi khidmadda xajinta',
  'Cancel this reservation': 'Jooji xajintan',
  'Cancel this name reservation? The fee is not refunded.': 'Ma joojinaysaa xajinta magacan? Lacagta dib laguuma celinayo.',
  'Reservation cancelled.': 'Xajinta waa la joojiyay.',
  'This name is held for you until': 'Magacan waa laguu hayaa ilaa',
  '. Nobody else can register or reserve it until then.': '. Qof kale ma diiwaangelin karo mana xajisan karo ilaa markaas.',
  'Apply for a licence with this name →': 'Ku codso ruqsad magacan →',
  'This name was used for licence application': 'Magacan waxaa loo isticmaalay codsiga ruqsadda',
  'The 30 days have passed and the name is free again. You can reserve it again if nobody else has.': '30-kii maalmood way dhammaadeen, magacuna mar kale waa bannaan yahay. Mar kale ayaad xajisan kartaa haddii qof kale aanu xajisan.',
  'This reservation was cancelled.': 'Xajintan waa la joojiyay.',
  'Name reserved': 'Magaca waa la xajiyay',
  'Used for a licence application': 'Loo isticmaalay codsi ruqsad',
  'Used for a licence': 'Loo isticmaalay ruqsad',
  'Reserved': 'La xajiyay',
  'Cancelled': 'La joojiyay',
  'Business name': 'Magaca ganacsiga',
  'Names': 'Magacyada',
  'Business names reserved before a licence application. A paid name is held for 30 days.': 'Magacyada ganacsiga ee la xajiyay ka hor codsiga ruqsadda. Magac la bixiyay waxaa la hayaa 30 maalmood.',
  '+ Reserve for a walk-in': '+ U xajiso qof yimid',
  'Reserved now': 'Hadda la xajiyay',
  'held for 30 days': 'la hayaa 30 maalmood',
  'not held until paid': 'lama hayo ilaa la bixiyo',
  'became applications': 'noqday codsiyo',
  'Reservation fees': 'Khidmadaha xajinta',
  'All reservations': 'Dhammaan xajinta',
  'Search name, owner or reference': 'Raadi magac, milkiile ama tixraac',
  'At the desk': 'Miiska',
  'Take payment': 'Qaado lacagta',
  'Name reservation': 'Xajinta magaca',
  'Name reservation fee': 'Khidmadda xajinta magaca',
  'Fee in US dollars': 'Khidmadda doolarka',
  'Paid once when an owner reserves a business name. The name is then held for 30 days.': 'Hal mar ayaa la bixiyaa marka milkiiluhu xajisto magac ganacsi. Magaca waxaa la hayaa 30 maalmood.',
  'Fees saved.': 'Khidmadaha waa la kaydiyay.',
  'Reserved name ·': 'Magac la xajiyay ·',
  'Want to secure the name first?': 'Ma rabtaa inaad marka hore magaca xaqiijiso?',
  'Reserve it for 30 days': 'Xajiso 30 maalmood',
  'before you apply.': 'intaadan codsan.',
  'Enter your application number, licence number or name reservation number.': 'Geli lambarka codsigaaga, lambarka ruqsadda ama lambarka xajinta magaca.',
  'e.g. APP-26101, HGL-2026-0105 or NAM-5001': 'tus. APP-26101, HGL-2026-0105 ama NAM-5001',
  'No reservation found for': 'Lama helin xajin loogu talagalay',
  'Services': 'Adeegyada',
  'Two services, one place': 'Laba adeeg, hal meel',
  'Business licence': 'Ruqsadda ganacsiga',
  'Apply, get graded by an evaluator, pay the yearly fee and receive a licence with a QR code. Renew every year.': 'Codso, qiimeeye ha ku qiimeeyo, bixi khidmadda sanadlaha ah oo hel ruqsad leh koodka QR. Sannad walba cusboonaysii.',
  'Apply for a licence →': 'Codso ruqsad →',
  'Reserve a name →': 'Xajiso magac →',
  'Apply for a licence': 'Codso ruqsad',
  'Reserve your business name, apply for your licence from your phone, have your business graded by an evaluator, and pay with Zaad or eDahab.': 'Xajiso magaca ganacsigaaga, ka codso ruqsaddaada telefoonkaaga, qiimeeye ha qiimeeyo ganacsigaaga, oo ku bixi Zaad ama eDahab.',
  'Online or at the municipality desk, with a reserved name or a new one checked instantly.': 'Khadka ama miiska Dawladda Hoose, adigoo isticmaalaya magac la xajiyay ama mid cusub oo isla markiiba la hubiyo.',
  'Evaluation': 'Qiimaynta',
  'Pay': 'Bixi',
  'Done': 'La dhammeeyay',
  'Your recent evaluations': 'Qiimayntaadii dhowayd',
  'Recent evaluations': 'Qiimayntii dhowayd',
  'No evaluations yet.': 'Weli qiimayn ma jirto.',
  'Grading': 'Qiimaynta',
  'Every grade is recorded with the checklist, photos, GPS and the evaluator\'s name.': 'Darajo kasta waxaa lagu diiwaangeliyaa liiska hubinta, sawirrada, GPS iyo magaca qiimeeyaha.',
  'Score': 'Dhibcaha',
  'Suggested': 'La soo jeediyay',
  'For evaluators and supervisors, on a phone': 'Qiimeeyayaasha iyo kormeerayaasha, telefoonka',
  'Field App · evaluators & supervisors': 'App-ka Goobta · qiimeeyayaasha iyo kormeerayaasha',
  'field staff (evaluators and supervisors)': 'shaqaalaha goobta (qiimeeyayaasha iyo kormeerayaasha)',
  'Payments': 'Lacag bixinta',
  'Businesses': 'Ganacsiyada',
  'Applications': 'Codsiyada',

  // Management
  'Management · Somaliland e-Business & Licensing (Demo)': 'Maamul · Ganacsiga iyo Ruqsadaha Somaliland (Tijaabo)',
  'e-Licensing': 'Ruqsad-e',
  'Overview': 'Guudmar',
  'Applications': 'Codsiyada',
  'Renewals': 'Cusboonaysiinta',
  'Revenue': 'Dakhliga',
  'Settings': 'Dejinta',
  'Staff': 'Shaqaalaha',
  'Quick actions': 'Ficillo degdeg ah',
  '+ Desk application': '+ Codsi miiska',
  'Latest applications': 'Codsiyadii ugu dambeeyay',
  'Fees collected per month': 'Khidmadaha la ururiyay bishii',
  'Collected per month': 'La ururiyay bishii',
  'Collected · 12 months': 'La ururiyay · 12 bilood',
  'Collected': 'La ururiyay',
  'Avg. approval time': 'Celceliska waqtiga ansixinta',
  '2.4 days': '2.4 maalmood',
  'Avg. score': 'Celceliska dhibcaha',
  'In progress': 'Socda',
  'Unpaid renewals': 'Cusboonaysiin aan la bixin',
  'Unpaid · expired': 'Lama bixin · dhacay',
  'All businesses': 'Dhammaan ganacsiyada',
  'Search name, district or licence': 'Raadi magac, degmo ama ruqsad',
  'Business register': 'Diiwaanka ganacsiga',
  'Every application, from submission to licence.': 'Codsi kasta, laga bilaabo gudbinta ilaa ruqsadda.',
  'Licences are paid every year. These are expired or expire within 30 days.': 'Ruqsadaha sannad walba ayaa la bixiyaa. Kuwani way dhaceen ama waxay dhacayaan 30 maalmood gudahood.',
  'Nothing to chase. Every licence is paid up.': 'Wax la daba galo ma jiraan. Ruqsad kasta waa la bixiyay.',
  'Reminded today': 'Maanta la xusuusiyay',
  'Reminded ✓': 'La xusuusiyay ✓',
  'owners can pay straight from the SMS': 'milkiilayaashu waxay si toos ah uga bixin karaan SMS-ka',
  'Send SMS': 'Dir SMS',
  'Send SMS to all': 'U dir SMS dhammaan',
  'System administrator': 'Maamulaha nidaamka',
  'In the live system reminders go out automatically 30 days, 7 days and 1 day before expiry.': 'Nidaamka dhabta ah xusuusinta si toos ah ayay u baxdaa 30 maalmood, 7 maalmood iyo 1 maalin ka hor dhicitaanka.',
  'Last payment': 'Lacag bixintii ugu dambaysay',
  'Grading by evaluator': 'Qiimaynta qiimeeye kasta',
  'Unusual patterns are easy to spot and check.': 'Qaababka aan caadiga ahayn way fudud tahay in la arko oo la hubiyo.',
  'Every payment goes straight to the government account, with a receipt and an automatic split.': 'Lacag bixin kastaa waxay si toos ah u gashaa akoonka dawladda, iyadoo leh rasiid iyo qaybin toos ah.',
  'Revenue split': 'Qaybinta dakhliga',
  'Revenue by district': 'Dakhliga degmo kasta',
  'Revenue by grade': 'Dakhliga darajo kasta',
  'Recent payments': 'Lacag bixintii dhowayd',
  'Municipality share': 'Qaybta Dawladda Hoose',
  'Municipality': 'Dawladda Hoose',
  'Ministry': 'Wasaaradda',
  'Agreed between the two directors. Applies to every new payment.': 'Waxaa isku raacay labada agaasime. Waxay khusaysaa lacag bixin kasta oo cusub.',
  'The agreed share applies to every new payment automatically.': 'Qaybta lagu heshiiyay waxay si toos ah u khusaysaa lacag bixin kasta oo cusub.',
  'Agreed split:': 'Qaybinta lagu heshiiyay:',
  '. Only the directors can change it.': '. Agaasimayaasha kaliya ayaa beddeli kara.',
  'Yearly licence fees': 'Khidmadaha ruqsadda sanadlaha ah',
  'Set by the government. Changes apply to new evaluations and renewals.': 'Waxaa dejisa dawladda. Isbeddelladu waxay khusaysaa qiimaynta cusub iyo cusboonaysiinta.',
  'Set by the municipality director': 'Waxaa dejiya agaasimaha Dawladda Hoose',
  'Save fees': 'Kaydi khidmadaha',
  'Fee table saved.': 'Shaxda khidmadaha waa la kaydiyay.',
  'Grading rule': 'Xeerka qiimaynta',
  'The evaluator answers four questions (premises size, location, staff, stock and equipment), each scored 1–4. The total suggests a grade, and the evaluator must give a reason to change it.': 'Qiimeeyuhu wuxuu ka jawaabaa afar su\'aalood (baaxadda goobta, goobta, shaqaalaha, alaabta iyo qalabka), mid kasta 1–4 dhibcood. Wadarta ayaa soo jeedisa darajo, qiimeeyuhuna waa inuu sabab bixiyo si uu u beddelo.',
  'Staff and levels': 'Shaqaalaha iyo heerarka',
  'The system admin adds staff and sets what each person can see and do.': 'Maamulaha nidaamku wuxuu ku daraa shaqaalaha oo dejiyaa waxa qof walba arki karo oo samayn karo.',
  'Level': 'Heerka',
  'Level updated.': 'Heerka waa la cusbooneysiiyay.',
  'ID': 'Aqoonsi',
  'Evaluator': 'Qiimeeye',
  'Active': 'Firfircoon',
  'In the live system reminders go out automatically 30 days, 7 days and 1 day before expiry, and inspectors see expired licences on their monthly visits.': 'Nidaamka dhabta ah xusuusinta si toos ah ayay u baxdaa 30 maalmood, 7 maalmood iyo 1 maalin ka hor dhicitaanka, kormeerayaashuna waxay arkaan ruqsadaha dhacay booqashooyinkooda bille ah.',
  'Payment': 'Lacag bixin',
};

// Text with numbers or names inside → Somali.
const SO_RX = [
  [/^(\d+) days ago$/, (m, n) => `${n} maalmood ka hor`],
  [/^(\d+)h ago$/, (m, n) => `${n} saacadood ka hor`],
  [/^yesterday$/, () => 'shalay'],
  [/^Grade ([A-D])$/, (m, g) => `Darajo ${g}`],
  [/^Business licence · (\d{4})$/, (m, y) => `Ruqsadda ganacsiga · ${y}`],
  [/^(.+) · valid to (.+)$/, (m, a, d) => `${a} · ansax ilaa ${d}`],
  [/^(\d+) a year$/, (m, n) => `${n} sannadkii`],
  [/^\/ year$/, () => '/ sannadkii'],
  [/^(\d+)\/16$/, (m, n) => `${n}/16`],
  [/^Owner: (.+)$/, (m, n) => `Milkiilaha: ${n}`],
  [/^· fee (\$[\d,]+)\/yr$/, (m, a) => `· khidmad ${a}/sannadkii`],
  [/^Already evaluated by (.+) on (.+): grade ([A-D])\.$/, (m, w, d, g) => `Waxaa horay u qiimeeyay ${w} ${d}: darajo ${g}.`],
  [/^Grade changes to review$/, () => 'Beddelka darajooyinka ee dib loo eegayo'],
  [/^Assign applications$/, () => 'Qaybi codsiyada'],
  [/^Checklist score$/, () => 'Dhibcaha liiska hubinta'],
  [/^→ suggested grade$/, () => '→ darajada la soo jeediyay'],
  [/^([\d.]+) days$/, (m, n) => `${n} maalmood`],
  [/^(\d+) businesses on record across (\d+) districts\.$/, (m, a, b) => `${a} ganacsi oo diiwaangashan ${b} degmo.`],
  [/^as of (.+)$/, (m, d) => `ilaa ${d}`],
  [/^(\d+) expired licences$/, (m, n) => `${n} ruqsadood oo dhacay`],
  [/^chase now →$/, () => 'hadda la daba gal →'],
  [/^(\d+) awaiting evaluation$/, (m, n) => `${n} sugaya qiimayn`],
  [/^(\d+) awaiting payment$/, (m, n) => `${n} sugaya lacag bixin`],
  [/^· (.+)$/, (m, x) => { const y = look(x); return y == null ? null : `· ${y}`; }],
  [/^valid until (.+)$/, (m, d) => `ansax ilaa ${d}`],
  [/^expired (.+)$/, (m, d) => `dhacay ${d}`],
  [/^This licence expired on (.+)\.$/, (m, d) => `Ruqsaddan waxay dhacday ${d}.`],
  [/^Pay (\$[\d,]+)$/, (m, a) => `Bixi ${a}`],
  [/^Approve the (\$[\d,]+) payment on (.*) \((.+)\)\.$/, (m, a, p, w) => `Ku ansixi lacagta ${a} telefoonka ${p} (${w}).`],
  [/^· (\$[\d,.]+) via (.+)$/, (m, a, w) => `· ${a} iyadoo loo marayo ${t(w)}`],
  [/^"(.+)" is held until (.+)\.$/, (m, n, d) => `"${n}" waa la hayaa ilaa ${d}.`],
  [/^Assigned: (.+)$/, (m, n) => `Loo qoondeeyay: ${n}`],
  [/^Assigned to (.+)\.$/, (m, n) => `Waxaa loo qoondeeyay ${n}.`],
  [/^(\d+) licences$/, (m, n) => `${n} ruqsadood`],
  [/^(\$[\d,]+)\+ a year$/, (m, a) => `${a}+ sannadkii`],
  [/^(\$[\d,]+) each$/, (m, a) => `${a} midkiiba`],
  [/^Accept ([A-D])$/, (m, g) => `Aqbal ${g}`],
  [/^Use ([A-D])$/, (m, g) => `Isticmaal ${g}`],
  [/^(\$[\d,.]+) · (.+)$/, (m, a, w) => `${a} · ${t(w)}`],
  [/^(.+) \((\d+)\)$/, (m, x, n) => { const y = t(x); return y === x ? null : `${y} (${n})`; }],
];

// Whole sentences built in the templates with values inside. Usage: tf('key', {a: 1}).
const SO_F = {
  'licence-status': 'Ruqsaddaada {no} {state}. Ku cusboonaysii {fee} Zaad ama eDahab, tixraac {id}.',
  'has-expired': 'way dhacday',
  'expires-on': 'waxay dhacaysaa {date}',
  'paid-sms': 'Lacagta {amount} waa la helay. Rasiid {receipt}. Ruqsadda {no} way ansax tahay ilaa {date}.',
  'estimate-note': 'Qiyaasta khidmaddaada waa lagu lifaaqay: darajada la filayo <b>{grade}</b>, qiyaastii <b>{fee}</b> sannadkii. Qiimeeyuhu wuxuu xaqiijinayaa booqashada.',
  'override-pending': 'Darajada la siiyay waa <b>{grade}</b>. Qiimeeyuhu wuxuu beddelay darajadii la soo jeediyay, sidaas darteed kormeeraha goobta ayaa hubinaya intaadan bixin.',
  'valid-until-sms': 'Ruqsaddu way ansax tahay ilaa <b>{date}</b>. Waxaad heli doontaa xusuusin SMS ah 30 maalmood ka hor inta aysan dhicin.',
  'graded-suggested': '{who} wuxuu siiyay <b>{grade}</b>; liiska hubintu wuxuu soo jeediyay <b>{suggested}</b> ({score}/16)',
  'split-line': '<b>{m}% Dawladda Hoose, {n}% Wasaaradda</b>',
};
const EN_F = {
  'licence-status': 'Your licence {no} {state}. Renew for {fee} with Zaad or eDahab, ref {id}.',
  'has-expired': 'has expired',
  'expires-on': 'expires on {date}',
  'paid-sms': 'Payment of {amount} received. Receipt {receipt}. Licence {no} valid until {date}.',
  'estimate-note': 'Your fee estimate is attached: likely grade <b>{grade}</b>, about <b>{fee}</b> a year. The evaluator confirms it on the visit.',
  'override-pending': 'Graded <b>{grade}</b>. The evaluator changed the suggested grade, so a field supervisor is checking it before you pay.',
  'valid-until-sms': 'Licence valid until <b>{date}</b>. You\'ll get an SMS reminder 30 days before it expires.',
  'graded-suggested': '{who} graded <b>{grade}</b>; checklist suggested <b>{suggested}</b> ({score}/16)',
  'split-line': '<b>{m}% municipality, {n}% ministry</b>',
};
function tf(key, vars = {}) {
  const s = (LANG === 'so' ? SO_F : EN_F)[key] || key;
  return s.replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? '');
}

const T_MISS = new Set();
function look(k) {
  if (SO[k] != null) return SO[k];
  for (const [rx, f] of SO_RX) { const m = k.match(rx); if (m) { const o = f(...m); if (o != null) return o; } }
  return null;
}
function t(s) {
  if (LANG !== 'so' || s == null) return s;
  const k = String(s).replace(/\s+/g, ' ').trim();
  if (!k || !/[A-Za-z]/.test(k)) return s;
  let out = look(k);
  // "Food & restaurant · 26 June": translate each part on its own.
  if (out == null && k.includes(' · ')) {
    const parts = k.split(' · ').map(p => p.trim() ? (look(p.trim()) ?? p) : p);
    if (parts.join(' · ') !== k) out = parts.join(' · ');
  }
  if (out == null) { T_MISS.add(k); return s; }
  const lead = String(s).match(/^\s*/)[0], trail = String(s).match(/\s*$/)[0];
  return lead + out + trail;
}

// Somali month names for dates and chart labels.
function fmtMonth(d, long) {
  return LANG === 'so' ? (long ? SO_MONTHS : SO_MONTHS_SHORT)[d.getMonth()] : EN_MONTHS_SHORT[d.getMonth()];
}

// Translate everything already on the page, then anything the app draws later.
(function () {
  if (LANG !== 'so') return;
  const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE']);
  const ATTRS = ['placeholder', 'title', 'aria-label'];
  function walk(root) {
    if (root.nodeType === 3) { tx(root); return; }
    if (root.nodeType !== 1 || SKIP.has(root.nodeName) || root.closest?.('[data-no-tr]')) return;
    ATTRS.forEach(a => { if (root.hasAttribute(a)) { const v = root.getAttribute(a), n = t(v); if (n !== v) root.setAttribute(a, n); } });
    if (root.nodeName === 'INPUT' && /^(button|submit)$/.test(root.type)) { const n = t(root.value); if (n !== root.value) root.value = n; }
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let n; while ((n = w.nextNode())) {
      if (n.nodeType === 3) tx(n);
      else if (SKIP.has(n.nodeName) || n.hasAttribute('data-no-tr')) continue;
      else ATTRS.forEach(a => { if (n.hasAttribute(a)) { const v = n.getAttribute(a), x = t(v); if (x !== v) n.setAttribute(a, x); } });
    }
  }
  function tx(node) {
    const p = node.parentElement;
    if (!p || SKIP.has(p.nodeName) || p.closest('[data-no-tr]')) return;
    const n = t(node.data);
    if (n !== node.data) node.data = n;
  }
  document.title = t(document.title);
  const start = () => {
    walk(document.body);
    new MutationObserver(ms => ms.forEach(m => {
      if (m.type === 'characterData') tx(m.target);
      else if (m.type === 'attributes') walk(m.target);
      else m.addedNodes.forEach(walk);
    })).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  const conf = window.confirm.bind(window);
  window.confirm = m => conf(t(m));
})();

// The SO / EN button in the header.
function langToggle() {
  const b = document.getElementById('lang');
  if (!b) return;
  b.textContent = LANG === 'so' ? 'EN' : 'SO';
  b.title = LANG === 'so' ? 'English' : 'Af-Soomaali';
  b.onclick = () => { try { localStorage.setItem('sl-lang', LANG === 'so' ? 'en' : 'so'); } catch (e) {} location.reload(); };
}
langToggle();
