const topics = ["match","privacy","safety","membership","community"];
const destination = Object.freeze({match:"#explore",privacy:"#values",safety:"#safety",membership:"#status",community:"#values"});
const keywords = [
 ["match","matching","flirt","date","dating","chat","sohbet","eşleşme","eslesme","beğeni","nachricht","treffen","rencontre","rendez-vous","coincidencia","citas","coqueteo","incontri","messaggio"],
 ["privacy","private","location","gps","visibility","profile","mahremiyet","gizlilik","konum","profil","privatsphäre","sichtbarkeit","standort","confidentialité","localisation","privacidad","ubicación","visibilidad","posizione","visibilità"],
 ["report","block","harassment","outing","blackmail","threat","stalking","discrimination","unsafe","şikâyet","sikayet","engelle","şantaj","ifşa","tehdit","ayrımcılık","melden","blockieren","erpressung","diskriminierung","bedrohung","signalement","signaler","bloquer","chantage","discrimination","denunciar","bloquear","chantaje","amenazas","discriminación","segnala","blocca","ricatto","minacce","discriminazione","acoso","harcèlement","taciz","belästigung"],
 ["membership","register","registration","signup","sign up","login","payment","subscribe","premium","üyelik","uye","kayıt","giriş","ödeme","mitgliedschaft","registrierung","anmeldung","zahlung","adhésion","inscription","paiement","membresía","registro","pago","iscrizione","registrazione","pagamenti"],
 ["community","friends","friendship","equality","events","community principles","topluluk","dostluk","arkadaş","etkinlik","eşitlik","gemeinschaft","freunde","freundschaft","gleichheit","communauté","amitié","égalité","comunidad","amistad","igualdad","comunità","amicizia","uguaglianza"]
];
function normalize(s) {
 return String(s??"").slice(0,240).toLowerCase().normalize("NFKD").replace(/\p{M}/gu,"").replace(/ı/g,"i").replace(/[^\p{L}\p{N}\s]/gu," ").replace(/\s+/g," ").trim();
}
function classify(query) {
 const input=" "+normalize(query)+" ";
 const scores=keywords.map(words=>words.reduce((n,w)=>n+Number(input.includes(" "+normalize(w)+" ")),0));
 // Prefer safety when an explicit safety intent is present.
 if(scores[2]>0)return topics[2];
 const max=Math.max(...scores);
 if(!max || scores.filter(x=>x===max).length>1)return null;
 return topics[scores.indexOf(max)];
}
function answer(locales,lang,topic) {
 const l=Object.hasOwn(locales,lang)?locales[lang]:locales.en;
 if(!topics.includes(topic))return {topic:null,text:l.welcome,href:null};
 return {topic,text:l.answers.split("|")[topics.indexOf(topic)],href:destination[topic]};
}
module.exports={topics,destination,normalize,classify,answer};
