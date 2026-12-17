// Participant search never changes entries, identities, or registration state.
const searchable=(value:string)=>value.normalize("NFKC").toLocaleLowerCase("en").trim();
export function rosterMatches(query:string,fields:readonly string[]){
 const terms=searchable(query).split(/\s+/).filter(Boolean);
 const haystack=fields.map(searchable).join(" ");
 return terms.every(term=>haystack.includes(term));
}
export function participantInitials(name:string){
 const words=name.trim().split(/\s+/).filter(Boolean);
 if(words.length===1&&/\p{Script=Han}/u.test(words[0]))return Array.from(words[0]).slice(0,2).join("");
 return words.slice(0,2).map(word=>Array.from(word)[0]).join("").toUpperCase()||"•";
}
