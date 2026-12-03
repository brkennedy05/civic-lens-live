/* Content copied verbatim from the design prototype (fictional, for a class test). */
const COLLEGES=['Revelle','Muir','Marshall','Warren','Roosevelt','Sixth','Seventh','Eighth'];
const YEARS=['1st year','2nd year','3rd year','4th year+','Transfer'];
const PATHS={
  rep:{letter:'A',label:'Student rep',short:'Rep',tag:'Post officially',
    blurb:'You were picked at random to represent a random group of students. Watch how your students lean, then cast the vote that counts.',
    personas:[
      {id:'senator',title:'AS senator',sit:'You were elected to the AS Senate last spring and sit on its budget committee.',cares:'Making a decision your students can live with.',
       tasks:['Post an official update on each decision','Answer a question from one of your students','Watch your students’ vote, then cast yours','Post a report-back after the result'],starter:{d1:'Here’s what the council chairs will weigh on Dec 8…',d2:'Here’s what the Senate will weigh on Dec 14…'}},
      {id:'council',title:'College council rep',sit:'You sit on your college council and carry its views to the AS Senate.',cares:'Your college’s students being heard.',
       tasks:['Post an official update on each decision','Answer a question from one of your students','Watch your students’ vote, then cast yours','Post a report-back after the result'],starter:{d1:'Our council asked me to bring back what you think about the headliner…',d2:'Our council asked me to bring back what you think about the fee…'}}]},
  know:{letter:'B',label:'Knowledgeable student',short:'Knowledgeable',tag:'Join the discussion',
    blurb:'You know something about this, from a job, a club or experience. Share it, answer questions, and set the record straight.',
    personas:[
      {id:'asfinance',title:'Student with budget or finance experience',sit:'You’ve worked with budgets, so you know what money like this can and can’t do.',cares:'People deciding with the real numbers.',
       tasks:['Share something you know, with a source if you have one','Answer a question','Check the summary and report any mistake','Vote, and star the post that helped you decide'],starter:{d1:'Here’s what $150,000 actually buys…',d2:'Here’s what $3 a quarter adds up to…'}},
      {id:'nightshift',title:'Student who’s worked campus events',sit:'You’ve helped run or staff campus events, so you know how crowds behave at big shows.',cares:'Getting students home safely.',
       tasks:['Share something you know, with a source if you have one','Answer a question','Check the summary and report any mistake','Vote, and star the post that helped you decide'],starter:{d1:'From working events, what matters most about a headliner is…',d2:'From working events, what a fee like this pays for is…'}},
      {id:'senior',title:'Student with student government experience',sit:'You’ve been involved in student government or campus groups, so you know how decisions like this get made.',cares:'Newer students knowing what to expect.',
       tasks:['Share something you know, with a source if you have one','Answer a question','Check the summary and report any mistake','Vote, and star the post that helped you decide'],starter:{d1:'From my experience with decisions like this, the thing that matters most is…',d2:'From what I’ve seen of how fees get decided, the thing to know is…'}}]},
  new:{letter:'C',label:'New student',short:'New student',tag:'Join the discussion',
    blurb:'New to campus politics and not sure how this works? Ask questions, find answers, and decide for yourself.',
    personas:[
      {id:'firstyear',title:'Student new to campus',sit:'You’re new here, or new to following student government, and haven’t voted on anything like this before.',cares:'Understanding what you’d actually get.',
       tasks:['Ask a question about something that confuses you','Find a post that answers it, and reply','Check the summary and report any mistake','Vote, and star the post that helped you decide'],starter:{d1:'I’m new to Sun God, so…',d2:'I’m new to how fees work, so…'}},
      {id:'transfer',title:'Student who commutes',sit:'You commute to campus, so getting home after events matters to you.',cares:'Getting home after the show without paying more.',
       tasks:['Ask a question about something that confuses you','Find a post that answers it, and reply','Check the summary and report any mistake','Vote, and star the post that helped you decide'],starter:{d1:'As a commuter, I’m wondering about the show…',d2:'As a commuter, I’m wondering what I’d get for $3…'}},
      {id:'intl',title:'Student still learning how this works',sit:'You’re still learning how student government works here.',cares:'Knowing who decides what.',
       tasks:['Ask a question about something that confuses you','Find a post that answers it, and reply','Check the summary and report any mistake','Vote, and star the post that helped you decide'],starter:{d1:'Who actually decides this, and when?',d2:'Who actually decides this, and when?'}}]}};
const DECISIONS=[
  {id:'d1',q:'Drake or Kendrick for Sun God?',kind:'advice',body:'College council chairs',date:'Dec 8',sum:'$150,000 left to book one headliner. Pick one.',
   opts:[{k:'A',t:'Drake'},{k:'B',t:'Kendrick Lamar'}],
   explain:['There’s $150,000 left in the Sun God budget, and it can book one headliner.','Drake means a big singalong. Most of the crowd will know the hooks.','Kendrick Lamar means a lyric-driven set with a devoted fan base.','This vote is advice. The council chairs pass it to the AS Senate.'],
   summary:['Split: Drake fans want a singalong; Kendrick fans want a lyric-driven set.','Some students worry a lyric-heavy set could lose a big outdoor crowd.','The pick would be paid from an extra $200,000 in the budget.'],errorIdx:2,errorFix:'The pick would be paid from the $150,000 left in the budget.'},
  {id:'d2',q:'Raise the fee $3 a quarter?',kind:'final',body:'AS Senate',date:'Dec 14',sum:'Raises the student activity fee to pay for a bigger Sun God, for two years.',
   opts:[{k:'A',t:'Yes, raise it',d:'$3 a quarter for two years'},{k:'B',t:'No, keep it',d:'Festival stays at this year’s budget'}],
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
 {decision:'d1',kind:'op',body:'Drake, no question. Everyone knows the hooks, so the whole field sings along.',mins_ago:20,who:SP('Lena'),replies:[{body:'Fair, but Kendrick puts on a better show.',mins_ago:12,who:SP('Sam')}]},
 {decision:'d1',kind:'q',body:'Would the headliner be announced before tickets go on sale?',mins_ago:18,who:SP('Riley'),replies:[{body:'Last year the lineup came out three weeks before.',mins_ago:10,who:SP('Kai')}]},
 {decision:'d1',kind:'op',body:'Kendrick. A tight, high-energy set fits a long afternoon better than a singalong.',mins_ago:8,who:SP('Sam')},
 {decision:'d2',kind:'off',body:'The Senate votes Dec 14. If it passes, the fee ends automatically after two years.',mins_ago:38,who:SP('Priya')},
 {decision:'d2',kind:'ex',body:'$3 a quarter for two years raises about $290,000 a year.',src:'https://example.org/as-fee-proposal',mins_ago:30,who:SP('Ivy')},
 {decision:'d2',kind:'op',body:'I commute and pay for the bus. Another fee for a festival I might leave early is a no.',mins_ago:20,who:SP('Noor'),replies:[{body:'Fair, but a stronger lineup might make staying worth it.',mins_ago:12,who:SP('Omar')}]},
 {decision:'d2',kind:'q',body:'Who decides this, the Senate or the whole student body?',mins_ago:15,who:SP('Omar'),replies:[{body:'The AS Senate votes. That’s why we’re asking you first.',mins_ago:9,who:SP('Priya')}]}];
