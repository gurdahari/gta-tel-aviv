// Press in the street. Everything here is INVENTED for the game: outlets, slogans, headlines and questions. No political side, no real outlet.

// colors: [main, second]. mic = short text on the microphone cube.
export const CHANNELS = [
  { id: 'dekel', kind: 'tv', he: 'ערוץ הדקל', en: 'Palm Channel', mic: 'דקל', colors: ['#0f5c4a', '#f0d9a2'], tone: 'dry', line: { he: 'מה שקרה, כמו שקרה', en: 'What happened, the way it happened' } },
  { id: 'sdera', kind: 'tv', he: 'טלוויזיית השדרה', en: 'Boulevard TV', mic: 'השדרה', colors: ['#3c1450', '#c8f04a'], tone: 'excited', line: { he: 'הרגע! ממש הרגע!', en: 'This very moment! This one!' } },
  { id: 'mazgan', kind: 'radio', he: 'רדיו מזגן', en: 'Radio Mazgan', mic: 'מזגן', colors: ['#bfe6f2', '#1d3b4f'], tone: 'calm', line: { he: 'קודם נושמים, אחר כך חדשות', en: 'Breathe first, then the news' } }, // mazgan = air conditioner
  { id: 'doda', kind: 'web', he: 'הדודה מהמרפסת', en: 'The Aunt on the Balcony', mic: 'הדודה', colors: ['#b8285a', '#ffe9a8'], tone: 'gossipy', line: { he: 'ראתה הכול, מספרת חצי', en: 'Saw everything, tells half' } },
];

// A crew in the street is usually three people: reporter, camera, technician. kind: role | prop | vehicle | place.
export const CREW = [
  { id: 'reporter', kind: 'role', he: 'כתבת שטח', en: 'Street reporter', look: 'smart jacket above, jeans and trainers below, earpiece with a curly wire, cube microphone', does: 'talks to the lens with the crowd behind, touches the earpiece, stops passers-by with a question' },
  { id: 'camera_operator', kind: 'role', he: 'צלם וידאו', en: 'Camera operator', look: 'broadcast camera on the shoulder, belt of batteries, cap', does: 'walks backwards in front of the reporter, kneels for a low angle, swings round to any loud noise' },
  { id: 'sound', kind: 'role', he: 'איש סאונד', en: 'Sound recordist', look: 'big headphones, mixer bag on the chest, long pole with a furry microphone', does: 'holds the pole just above the picture, raises a hand for ten seconds of quiet' },
  { id: 'technician', kind: 'role', he: 'טכנאי שידור', en: 'Broadcast technician', look: 'black transmitter backpack with short aerials, cable reel, tape hanging from the belt', does: 'watches the signal on a small screen, keeps cables off the path' },
  { id: 'producer', kind: 'role', he: 'מפיקת שטח', en: 'Field producer', look: 'a phone in each hand, folder under the arm, earpiece', does: 'counts down on her fingers, looks for people to interview' },
  { id: 'photographer', kind: 'role', he: 'צלם עיתונות', en: 'Press photographer', look: 'two cameras on crossed straps, one with a long lens, waistcoat full of pockets', does: 'climbs the step-ladder, shoots over the heads, checks the screen, moves ten metres on' },
  { id: 'radio_reporter', kind: 'role', he: 'כתבת רדיו', en: 'Radio reporter', look: 'hand recorder with a foam cube, headphones, notebook', does: 'records a minute of street sound with closed eyes, then speaks softly' },
  { id: 'web_reporter', kind: 'role', he: 'כתב אתר', en: 'Web reporter', look: 'phone on a stabiliser, clip-on microphone, power bank on a cable', does: 'films upright, narrates everything, goes live without warning' },
  { id: 'drone_pilot', kind: 'role', he: 'מפעיל רחפן', en: 'Drone pilot', look: 'reflective vest, controller on a neck strap, folding landing mat', does: 'looks at the screen, then up, then at the screen again' },
  { id: 'crew_operator', kind: 'role', he: 'צלם במה', en: 'Platform camera operator', look: 'headset with a boom microphone, camera on a heavy tripod', does: 'pans slowly over the crowd, answers the director with one thumb' },
  { id: 'ob_van', kind: 'vehicle', he: 'ניידת שידור', en: 'Outside-broadcast van', look: 'white van with a stripe in the channel colours, telescopic mast or dish on the roof, side door open on a wall of small screens', does: 'parks behind cones, the mast rises slowly, a generator hums' },
  { id: 'live_backpack', kind: 'prop', he: 'תרמיל שידור', en: 'Live backpack', look: 'black backpack with a row of short aerials', does: 'sends the picture over the mobile network, so many crews come without a van' },
  { id: 'cube_mic', kind: 'prop', he: 'מיקרופון קובייה', en: 'Cube microphone', look: 'hand microphone with a foam head and a cube in the channel colours', does: 'moves from mouth to mouth, a little too close' },
  { id: 'mic_cluster', kind: 'prop', he: 'אשכול מיקרופונים', en: 'Microphone cluster', look: 'several cubes taped to one stand', does: 'stands in front of whoever is about to make a statement' },
  { id: 'camera_light', kind: 'prop', he: 'פנס מצלמה', en: 'Camera light', look: 'small LED panel on the camera, or two panels on stands at night', does: 'lights one face and leaves the rest of the street dark' },
  { id: 'step_ladder', kind: 'prop', he: 'סולם צלמים', en: 'Photographer step-ladder', look: 'aluminium, three or four steps, a strip of coloured tape to tell whose it is', does: 'stands in a row with others at the edge of the crowd' },
  { id: 'press_vest', kind: 'prop', he: 'אפוד עיתונות', en: 'Press vest', look: 'dark blue, large light letters front and back: עיתונות / PRESS', does: 'worn when the evening gets rough' },
  { id: 'press_helmet', kind: 'prop', he: 'קסדת עיתונות', en: 'Press helmet', look: 'dark blue or white, a strip on the front: PRESS', does: 'hangs from the backpack until it is needed' },
  { id: 'press_card', kind: 'prop', he: 'תעודת עיתונאי', en: 'Press card', look: 'plastic card on a neck cord with a photo and the channel colours, no state emblem', does: 'held up at a barrier' },
  { id: 'press_drone', kind: 'prop', he: 'רחפן צילום', en: 'Press drone', look: 'small grey quadcopter with a camera underneath, one green and one red light', does: 'hovers high over the junction' },
  { id: 'camera_platform', kind: 'place', he: 'במת צלמים', en: 'Camera platform', look: 'raised deck behind crowd barriers, tripods side by side, cables under rubber ramps', does: 'gives every channel the same view of the stage' },
  { id: 'roof_booth', kind: 'place', he: 'אולפן גג', en: 'Rooftop studio booth', look: 'glass or tent booth on a roof, two chairs, small table, warm lights, the street far below', does: 'glows all evening above the crowd' },
  { id: 'cable_ramp', kind: 'prop', he: 'פס כבלים', en: 'Cable ramp', look: 'black rubber strip with a yellow lid across the pavement', does: 'makes scooters slow down' },
  { id: 'crew_corner', kind: 'place', he: 'פינת הצוות', en: 'Crew corner', look: 'folding chair, equipment cases, power strip, paper coffee cups, rain covers', does: 'where everyone waits for the next live slot' },
];

// Ticker templates. Slots: {street} = name of a street or square; {count} = a number, always 2 or more (people, vehicles, minutes, degrees, as the line says);
// {thing} = one object without "the", in English with its article ("a traffic cone"). Deaths are worded soberly: show no joke next to them.
export const HEADLINES = {
  crash: [
    { he: 'תאונה ב{street}: {count} כלי רכב, אפס נימוסים', en: 'Crash near {street}: {count} vehicles, zero manners' },
    { he: 'נשיקת פגושים ב{street}. הנהגים מחליפים פרטים והאשמות', en: 'Bumpers kiss near {street}. Drivers swap details and blame' },
    { he: 'רכב התנגש ב{street} בחפץ דומם: {thing}. אין נפגעים', en: 'Vehicle runs into {thing} near {street}. No one hurt' },
  ],
  chase: [
    { he: 'מרדף ב{street}: הניידת מאחור, הסקרנות מקדימה', en: 'Chase near {street}: patrol car behind, curiosity in front' },
    { he: 'מרדף של {count} דקות הסתיים ב{street}. הפקק ניצח', en: 'A {count}-minute chase ends near {street}. The traffic jam won' },
    { he: 'המשטרה מחפשת רכב שעבר ב{street} מהר יותר מהחדשות', en: 'Police seek a vehicle that passed {street} faster than the news' },
  ],
  protest_big: [
    { he: 'המונים ב{street}: {count} לפי המארגנים, פחות לפי מי שמחפש חניה', en: 'Huge crowd near {street}: {count} say the organisers, fewer say people looking for parking' },
    { he: 'אין מקום לסיכה ב{street}: {count} מפגינים והרבה מאוד דגלים', en: 'No room for a pin near {street}: {count} protesters and a great many flags' },
    { he: 'העצרת הגדולה ב{street} הסתיימה. המטאטאים נכנסו לפעולה', en: 'The big rally near {street} is over. The brooms go to work' },
  ],
  protest_small: [
    { he: 'הפגנה קטנה ב{street}: {count} אנשים, מגפון אחד, הרבה אוויר', en: 'Small protest near {street}: {count} people, one megaphone, plenty of breath' },
    { he: 'קומץ מפגינים ב{street}. כל אחד הביא שלט, וגם דעה', en: 'A handful of protesters near {street}. Each brought a sign, and an opinion' },
    { he: 'משמרת מחאה ב{street}: הנהגים צופרים. לא ברור בעד מי', en: 'Vigil near {street}: drivers are honking. For which side is not clear' },
  ],
  water_cannon: [
    { he: 'מכת"זית הופעלה ב{street}. {count} אנשים נרטבו, חלקם רק חיכו לאוטובוס', en: 'Water cannon used near {street}. {count} people soaked, some were only waiting for a bus' },
    { he: 'סילון מים פיזר את הקהל ב{street}. הכביש נשטף, הוויכוח נשאר', en: 'Water jet clears the crowd near {street}. The road is washed, the argument stays' },
    { he: 'המשטרה: המכת"זית ב{street} הופעלה לפי הנוהל. המפגינים: הנוהל רטוב', en: 'Police: the water cannon near {street} went by the book. Protesters: the book is wet' },
  ],
  cat_rescue: [
    { he: 'חתול חולץ מעץ ב{street}. סירב להתראיין', en: 'Cat rescued from a tree near {street}. Declined to be interviewed' },
    { he: 'אחרי {count} דקות על העץ: חתול ב{street} ירד בתנאים שלו', en: 'After {count} minutes up a tree, a cat near {street} comes down on its own terms' },
    { he: 'חתול ניצל ב{street} בעזרת עוברי אורח. לטענתו הכול תוכנן מראש', en: 'Passers-by save a cat near {street}. The cat says it was all planned' },
  ],
  kindness: [
    { he: 'רגע טוב ב{street}: ארנק אבוד חזר לבעליו עם כל מה שהיה בו', en: 'A good moment near {street}: a lost wallet is returned with everything still in it' },
    { he: 'סלים כבדים מ{street} הגיעו לקומה הרביעית בזכות יד זרה', en: 'Heavy shopping from {street} reaches the fourth floor thanks to a stranger' },
    { he: '{count} אנשים קיבלו היום עזרה ב{street}. אף אחד לא ביקש תמונה', en: '{count} people got a helping hand near {street} today. Nobody asked for a photo' },
  ],
  theft: [
    { he: 'גניבה ב{street}. הפריט החסר: {thing}', en: 'Theft near {street}. Missing: {thing}' },
    { he: 'נלקח בלי רשות מ{street}: {thing}. הבעלים מבקשים רק הסבר', en: 'Taken without asking from {street}: {thing}. The owners only want an explanation' },
    { he: '{count} דיווחי גניבה ב{street}. המשטרה ממליצה לנעול, השכנים ממליצים לצעוק', en: '{count} thefts reported near {street}. Police advise locking, neighbours advise shouting' },
  ],
  fire: [
    { he: 'שריפה ב{street}. {count} צוותי כיבוי במקום, הציבור מתבקש להתרחק', en: 'Fire near {street}. {count} fire crews at the scene, the public is asked to keep away' },
    { he: 'האש ב{street} כבתה. אין נפגעים, נשאר ריח', en: 'The fire near {street} is out. No one hurt, the smell remains' },
    { he: 'פח בוער ב{street} כובה בבקבוק מים של עובר אורח', en: "Burning bin near {street} put out with a passer-by's bottle of water" },
  ],
  statue: [
    { he: 'פסל ב{street} התעורר הבוקר עם תוספת על הראש: {thing}', en: 'Statue near {street} wakes up with something on its head: {thing}' },
    { he: 'העירייה בודקת מי טיפס על הפסל ב{street}. הפסל לא ראה כלום', en: 'City hall asks who climbed the statue near {street}. The statue saw nothing' },
    { he: 'הפסל ב{street} זז {count} סנטימטרים. מבקרי האמנות מרוצים', en: 'The statue near {street} has moved {count} centimetres. Art critics approve' },
  ],
  scooter_pile: [
    { he: 'ערימת קורקינטים ב{street}: {count} כלים, אפס רוכבים', en: 'Scooter pile near {street}: {count} scooters, no riders' },
    { he: 'אמנות או חניה? {count} קורקינטים נערמו ב{street}', en: 'Art or parking? {count} scooters heaped near {street}' },
    { he: 'המדרכה ב{street} נעלמה מתחת לקורקינטים. הולכי הרגל עוקפים', en: 'The pavement near {street} has vanished under scooters. Pedestrians go round' },
  ],
  live_interrupt: [
    { he: 'שידור חי ב{street} הופרע לטובת ד"ש לאמא', en: 'Live broadcast near {street} interrupted to say hello to Mum' },
    { he: 'הכתבת שאלה, הקהל ב{street} ענה ביחד. התמלול יימשך עד מחר', en: 'The reporter asked, the crowd near {street} answered all at once. The transcript will take until tomorrow' },
    { he: '{count} אנשים נופפו למצלמה ב{street}. המצלמה נופפה בחזרה', en: '{count} people waved at the camera near {street}. The camera waved back' },
  ],
  traffic_jam: [
    { he: 'פקק ב{street}: {count} דקות למאתיים מטר. ברגל הייתם מגיעים אתמול', en: 'Jam near {street}: {count} minutes for two hundred metres. On foot you would have arrived yesterday' },
    { he: 'התנועה ב{street} עומדת. רק הצופרים עובדים', en: 'Traffic near {street} is at a standstill. Only the horns are working' },
    { he: '{count} נהגים ב{street} משוכנעים שהנתיב השני מהיר יותר', en: '{count} drivers near {street} are convinced that the other lane is faster' },
  ],
  power_cut: [
    { he: 'הפסקת חשמל ב{street}. השכנים יצאו למרפסות וגילו זה את זה', en: 'Power cut near {street}. Neighbours step onto their balconies and discover each other' },
    { he: 'הרמזורים ב{street} כבויים. סעו לאט, תנו זכות, תודו ביד', en: 'Traffic lights near {street} are out. Drive slowly, give way, wave thanks' },
    { he: 'אחרי {count} דקות בחושך חזר החשמל ל{street}. הגלידה לא שרדה', en: 'After {count} minutes in the dark, power is back near {street}. The ice cream did not make it' },
  ],
  crowd_panic: [
    { he: 'בהלה ב{street} אחרי רעש חזק. הקהל התפזר, לא ידוע על נפגעים', en: 'Panic near {street} after a loud noise. The crowd has dispersed, no injuries known' },
    { he: '{count} אנשים התרחקו מ{street} בתוך דקות. המשטרה מבקשת ללכת ולא לרוץ', en: '{count} people left the area of {street} within minutes. Police ask everyone to walk, not run' },
    { he: 'הרגיעה חזרה ל{street}. נעליים שאבדו ממתינות לבעליהן', en: 'Calm is back near {street}. Lost shoes are waiting for their owners' },
  ],
  death: [
    { he: 'אדם נהרג ב{street}. המשטרה חוקרת את נסיבות האירוע', en: 'A person has died near {street}. Police are investigating the circumstances' },
    { he: 'אסון ב{street}: {count} בני אדם נהרגו. פרטים יימסרו רק לאחר הודעה למשפחות', en: 'Tragedy near {street}: {count} people have died. Details will follow only after the families are told' },
    { he: 'מת מפצעיו אדם שנפגע באירוע ב{street}. יהי זכרו ברוך', en: 'A person injured near {street} has died in hospital. May their memory be a blessing' },
  ],
  arrest: [
    { he: 'מעצר ב{street}: חשוד אחד, {count} טלפונים מצלמים', en: 'Arrest near {street}: one suspect, {count} phones filming' },
    { he: '{count} בני אדם עוכבו לבירור ב{street}. רובם כבר בדרך הביתה', en: '{count} people held for questioning near {street}. Most are already on their way home' },
    { he: 'חשוד נעצר ב{street} אחרי ריצה קצרה. לשני הצדדים נגמר האוויר', en: 'Suspect arrested near {street} after a short run. Both sides were out of breath' },
  ],
  dance: [
    { he: 'ריקוד ספונטני ב{street}: {count} רוקדים, ומישהו מתופף על פח', en: 'Spontaneous dancing near {street}: {count} dancers, and someone drumming on a bin' },
    { he: 'התנועה ב{street} נעצרה לטובת ריקוד. גם הנהגים יצאו', en: 'Traffic near {street} stops for a dance. The drivers got out too' },
    { he: 'הרוקדים ב{street} ממשיכים גם אחרי שהמוזיקה נגמרה', en: 'Dancers near {street} carry on after the music has stopped' },
  ],
  food: [
    { he: 'תור של {count} איש לפלאפל ב{street}. הטחינה מחזיקה מעמד', en: 'Queue of {count} for falafel near {street}. The tahini is holding out' },
    { he: 'ויכוח ב{street}: עמבה מלמעלה או מלמטה? {count} מומחים במקום', en: 'Dispute near {street}: amba on top or underneath? {count} experts at the scene' },
    { he: 'אוכל חינם ב{street}. {count} איש גילו פתאום שהם רעבים', en: 'Free food near {street}. {count} people suddenly discover they are hungry' },
  ],
  weather: [
    { he: '{count} מעלות ב{street}. מקום בצל הוא הנכס החם בעיר', en: '{count} degrees near {street}. A spot in the shade is the hottest property in town' },
    { he: 'גשם ב{street}: מטרייה אחת לכל {count} אנשים', en: 'Rain near {street}: one umbrella for every {count} people' },
    { he: 'רוח חזקה ב{street}. נצפה באוויר: {thing}', en: 'Strong wind near {street}. Spotted in the air: {thing}' },
  ],
};

// Live questions to a passer-by, neutral to every side and written without gender in Hebrew. about: any | protest | traffic | crash | alarm | power_cut | weather | food | kindness | city.
// After a death or a serious injury nobody is asked anything: the crew keeps its distance.
export const QUESTIONS = [
  { he: 'מה ראית כאן בדקות האחרונות?', en: 'What have you seen here in the last few minutes?', about: 'any' },
  { he: 'מאיפה הגעת הנה היום?', en: 'Where have you come from today?', about: 'any' },
  { he: 'איזו מילה אחת מתארת את האווירה כאן?', en: 'Which one word describes the mood here?', about: 'any' },
  { he: 'מה כדאי שיידעו על הרחוב הזה מי שצופים מהבית?', en: 'What should people watching at home know about this street?', about: 'any' },
  { he: 'מה התוכנית להמשך הערב?', en: 'What are the plans for the rest of the evening?', about: 'any' },
  { he: 'מה הביא אותך לכאן הערב?', en: 'What brought you here this evening?', about: 'protest' },
  { he: 'מה כתוב על השלט, ומי כתב אותו?', en: 'What does the sign say, and who wrote it?', about: 'protest' },
  { he: 'מה חשוב לך לומר למי שעומד בצד השני של הכביש?', en: 'What would you like to say to someone standing on the other side of the road?', about: 'protest' },
  { he: 'יש משהו ששני הצדדים מסכימים עליו?', en: 'Is there anything both sides agree on?', about: 'protest' },
  { he: 'מה השתנה מאז ההפגנה הקודמת?', en: 'What has changed since the last demonstration?', about: 'protest' },
  { he: 'כמה זמן כבר עומדים כאן?', en: 'How long has everyone been standing here?', about: 'traffic' },
  { he: 'לאן ניסית להגיע, ומי מחכה לך שם?', en: 'Where were you trying to get to, and who is waiting for you there?', about: 'traffic' },
  { he: 'היית כאן ברגע שזה קרה?', en: 'Were you here at the moment it happened?', about: 'crash' },
  { he: 'מי הגיע ראשון לעזור?', en: 'Who was the first to help?', about: 'crash' },
  { he: 'מתי היה ברור שצריך להתרחק?', en: 'When was it clear that it was time to move away?', about: 'alarm' },
  { he: 'הכול בסדר עכשיו? צריך משהו?', en: 'Is everything all right now? Do you need anything?', about: 'alarm' },
  { he: 'מה עושים כשאין חשמל בכל הרחוב?', en: 'What do you do when the whole street has no power?', about: 'power_cut' },
  { he: 'איך מסתדרים עם מזג האוויר הזה?', en: 'How do you cope with this weather?', about: 'weather' },
  { he: 'איפה אוכלים טוב במרחק הליכה מכאן?', en: 'Where is the good food within walking distance?', about: 'food' },
  { he: 'ראית היום מישהו עושה משהו טוב?', en: 'Have you seen someone do something good today?', about: 'kindness' },
  { he: 'מה היה כאן לפני עשר שנים?', en: 'What was here ten years ago?', about: 'city' },
  { he: 'איך נשמע הרחוב הזה לעומת אתמול?', en: 'How does this street sound compared with yesterday?', about: 'city' },
  { he: 'איזו פינה ברחוב הזה אסור לפספס?', en: 'Which corner of this street should nobody miss?', about: 'city' },
  { he: 'איך נראה הרחוב בשלוש לפנות בוקר?', en: 'What does this street look like at three in the morning?', about: 'city' },
];
