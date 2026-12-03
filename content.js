/* Content copied verbatim from the design prototype (fictional, for a class test). */
const COLLEGES=['Revelle','Muir','Marshall','Warren','Roosevelt','Sixth','Seventh','Eighth'];
const YEARS=['1st year','2nd year','3rd year','4th year+','Transfer'];
const PATHS={
  rep:{letter:'A',label:'Student rep',short:'Rep',tag:'Post officially',
    blurb:'You were picked at random to represent a random group of students. Watch how your students lean, then cast the vote that counts.',
    personas:[
      {id:'senator',title:'AS senator',sit:'You were elected to the AS Senate last spring and sit on its budget committee.',cares:'Making a decision your students can live with.',
       tasks:['Post an official update on each decision','Answer a question from one of your students','Watch your students’ vote, then cast yours','Post a report-back after the result'],starter:'Here’s what the Senate will weigh on Dec 14…'},
      {id:'council',title:'College council rep',sit:'You sit on your college council and carry its views to the AS Senate.',cares:'Your college’s students being heard.',
       tasks:['Post an official update on each decision','Answer a question from one of your students','Watch your students’ vote, then cast yours','Post a report-back after the result'],starter:'Our council asked me to bring back what you think about…'}]},
  know:{letter:'B',label:'Knowledgeable student',short:'Knowledgeable',tag:'Join the discussion',
    blurb:'You know something about this, from a job, a club or experience. Share it, answer questions, and set the record straight.',
    personas:[
      {id:'asfinance',title:'AS finance member',sit:'You have seen the festival budget line by line.',cares:'People deciding with the real numbers.',
       tasks:['Share something you know, with a source if you have one','Answer a question','Check the summary and report any mistake','Vote, and star the post that helped you decide'],starter:'Here’s what $150,000 actually buys…'},
      {id:'nightshift',title:'Price Center night shift',sit:'You worked event nights and know how crowds behave at big shows.',cares:'Getting students home safely.',
       tasks:['Share something you know, with a source if you have one','Answer a question','Check the summary and report any mistake','Vote, and star the post that helped you decide'],starter:'Last year the crowd for the headliner was…'},
      {id:'senior',title:'Fourth-year who’s been to three Sun Gods',sit:'You’ve seen the festival with a big headliner and with a small one.',cares:'Newer students knowing what to expect.',
       tasks:['Share something you know, with a source if you have one','Answer a question','Check the summary and report any mistake','Vote, and star the post that helped you decide'],starter:'From three years of Sun God, the thing that matters most is…'}]},
  new:{letter:'C',label:'New student',short:'New student',tag:'Join the discussion',
    blurb:'New to campus politics and not sure how this works? Ask questions, find answers, and decide for yourself.',
    personas:[
      {id:'firstyear',title:'First-year in the dorms',sit:'Your first quarter on campus. You’ve never voted on anything here.',cares:'Understanding what you’d actually get.',
       tasks:['Ask a question about something that confuses you','Find a post that answers it, and reply','Check the summary and report any mistake','Vote, and star the post that helped you decide'],starter:'This is my first Sun God, so…'},
      {id:'transfer',title:'New transfer student',sit:'You transferred this fall and commute 40 minutes by bus.',cares:'Getting home after the show without paying more.',
       tasks:['Ask a question about something that confuses you','Find a post that answers it, and reply','Check the summary and report any mistake','Vote, and star the post that helped you decide'],starter:'As a commuter, I’m wondering…'},
      {id:'intl',title:'International first-year',sit:'You arrived in September and are still learning how student government works.',cares:'Knowing who decides what.',
       tasks:['Ask a question about something that confuses you','Find a post that answers it, and reply','Check the summary and report any mistake','Vote, and star the post that helped you decide'],starter:'Who actually decides this, and when?'}]}};
const DECISIONS=[
  {id:'d1',q:'SZA or Steve Lacy?',kind:'advice',body:'College council chairs',date:'Dec 8',sum:'$150,000 left to book one headliner. Pick one.',
   opts:[{k:'A',t:'SZA',d:'R&B hits everyone knows',ic:'mic'},{k:'B',t:'Steve Lacy',d:'Laid-back groove, cult favorite',ic:'mic'}],
   explain:['There’s $150,000 left in the Sun God budget, and it can book one headliner.','SZA means a big R&B singalong. Most of the crowd will know the words.','Steve Lacy means a laid-back, groove-heavy set with a devoted fan base.','This vote is advice. The council chairs pass it to the AS Senate.'],
   summary:['Split: SZA fans want a singalong; Steve Lacy fans want a chill, groove-heavy set.','Some students worry a mellow set could lose a big outdoor crowd.','The pick would be paid from an extra $200,000 in the budget.'],errorIdx:2,errorFix:'The pick would be paid from the $150,000 left in the budget.'},
  {id:'d2',q:'Raise the fee $3 a quarter?',kind:'final',body:'AS Senate',date:'Dec 14',sum:'Raises the student activity fee to pay for a bigger Sun God, for two years.',
   opts:[{k:'A',t:'Yes, raise it',d:'$3 a quarter for two years',ic:'check'},{k:'B',t:'No, keep it',d:'Festival stays at this year’s budget',ic:'x'}],
   explain:['Every undergraduate pays a student activity fee each quarter. It funds events like Sun God.','Yes adds $3 a quarter for two years, then it ends on its own.','No keeps the fee and the festival budget where they are.','This is the final vote. The AS Senate decides.'],
   summary:['Supporters say $3 is small for a better festival.','Commuters ask what they get if they can’t stay late.','The fee would rise $5 a quarter.'],errorIdx:2,errorFix:'The fee would rise $3 a quarter.'}];
const STAGES=['draft','open','closed','vote','result'];
const STAGE_NAME={draft:'Not open yet',open:'Open',closed:'Closed',vote:'Vote',result:'Result'};
const STATUS={draft:'Opens soon',open:'Open for posts',closed:'Check the summary',vote:'Voting now',result:'Result is in'};
const NEXT={draft:'Open the discussion',open:'Close the discussion',closed:'Start the vote',vote:'Show the result',result:null};
const KIND={off:['Official update','flag'],q:['Question','q'],op:['Opinion','op'],ex:['Explanation','ex']};

/* Starter posts so discussions don't open empty (the team console adds them with one click).
   Text is taken from the prototype's seed posts; authors are fictional. */
const W=(name,college,year,label,rep=false)=>({name,college,year,label,rep});
const SEED_PEOPLE={Jordan:W('Jordan','Warren','3rd year','College council rep',true),Priya:W('Priya','Revelle','2nd year','AS senator',true),
  Devon:W('Devon','Revelle','4th year+','AS finance member'),Kai:W('Kai','Eighth','2nd year','Price Center night shift'),
  Ivy:W('Ivy','Muir','2nd year','AS finance member'),Lena:W('Lena','Sixth','Transfer','New transfer student'),
  Riley:W('Riley','Roosevelt','1st year','First-year in the dorms'),Omar:W('Omar','Revelle','1st year','International first-year'),
  Noor:W('Noor','Seventh','Transfer','New transfer student'),Sam:W('Sam','Warren','1st year','First-year in the dorms')};
const SP=n=>SEED_PEOPLE[n];
const SEED_ITEMS=[
 {decision:'d1',kind:'off',body:'Council chairs will read every post here before Dec 8. Ask me anything about the two artists.',mins_ago:40,who:SP('Jordan')},
 {decision:'d1',kind:'ex',body:'The Sun God budget has $150,000 left, which is enough to book one headliner.',src:'https://example.org/sungod-budget',mins_ago:34,who:SP('Devon')},
 {decision:'d1',kind:'op',body:'SZA, no question. Everyone knows the words, so the whole field sings along.',mins_ago:20,who:SP('Lena'),replies:[{body:'Fair, but Steve Lacy is better for just hanging out with friends.',mins_ago:12,who:SP('Sam')}]},
 {decision:'d1',kind:'q',body:'Would the headliner be announced before tickets go on sale?',mins_ago:18,who:SP('Riley'),replies:[{body:'Last year the lineup came out three weeks before.',mins_ago:10,who:SP('Kai')}]},
 {decision:'d1',kind:'op',body:'Steve Lacy. A chill set fits a long afternoon better than a huge singalong.',mins_ago:8,who:SP('Sam')},
 {decision:'d2',kind:'off',body:'The Senate votes Dec 14. If it passes, the fee ends automatically after two years.',mins_ago:38,who:SP('Priya')},
 {decision:'d2',kind:'ex',body:'$3 a quarter for two years raises about $290,000 a year.',src:'https://example.org/as-fee-proposal',mins_ago:30,who:SP('Ivy')},
 {decision:'d2',kind:'op',body:'I commute and pay for the bus. Another fee for a festival I might leave early is a no.',mins_ago:20,who:SP('Noor'),replies:[{body:'Fair, but a stronger lineup might make staying worth it.',mins_ago:12,who:SP('Omar')}]},
 {decision:'d2',kind:'q',body:'Who decides this, the Senate or the whole student body?',mins_ago:15,who:SP('Omar'),replies:[{body:'The AS Senate votes. That’s why we’re asking you first.',mins_ago:9,who:SP('Priya')}]}];
