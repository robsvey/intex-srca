// Editorial photography provided by SRCA.
// Our photo library. The key is the image file name in prototype/assets, and the value is the alt text
// that screen readers read out loud (accessibility).
const photos = {
  'lindley-founders':'Janis and Corey Lindley overlooking the coast',
  'kids-beach':'Children playing on a dark sand beach',
  'crew-orange':'A local water crew beside a new tank',
  'kids-boat':'Children sitting together under a boat on the beach',
  'sink-done':'A child beside a newly finished concrete washing sink',
  'bathroom-new':'A newly built bathroom with a toilet and tiled walls',
  'crew-wall':'A local crew building a block wall for a water station',
  'home-frame':'The timber frame of a new home among banana trees',
  'hero-kids':'Three children smiling on a hammock in a village garden',
  school:'Blue and yellow school buildings in Honiara',
  'classroom-detail':'School bags and exercise books beside a classroom window',
  'wash-installation':'The installation crew beside a rainwater tank on its concrete base',
  rainwater:'A rainwater tank and outdoor tap beside banana trees',
  'station-work':'Crew members laying concrete blocks at a water project',
  'family-washing':'Wash buckets outside a family home',
  'repair-before':'Weathered timber walls and a corrugated roof before the home repair',
  'repair-after':'The repaired blue home with a red roof, covered veranda and exterior steps',
  'honiara-team':'The Honiara office team gathered for a group photograph',
  'field-officers':'Two SRCA field officers on a covered veranda',
  'business-class':'Participants working at tables in a small business class',
  'village-jetty':'A wooden jetty leading from the water to palm-lined homes',
  'enterprise-detail':'Fresh tomatoes at the market in Honiara',
  workshop:'A raised timber frame under construction among banana trees',
  malaita:'Coastal homes beside the water on Malaita',
  'woman-flowers':'A smiling woman beside red flowers in her village',
  'founders-tank':'Corey and Janis Lindley with children and families beside a new water tank',
  'janis-tank':'Janis Lindley with two women beside a new water tank',
  'school-children':'Students in green and blue uniforms gathered with their teachers',
  'tank-family':'A family and their neighbors beside their new blue water tank',
  'girls-buckets':'Two girls with water buckets outside their home',
  'wash-station':'A finished wash station and water tank with the family who uses it',
  'mother-baby':'A young woman holding a baby in her village',
  'classroom-kids':'Students in green uniforms at their desks in a classroom',
  'office-team':'The SR&C team in the Honiara office',
  'woman-house':'A woman standing on the floor of her home as it is rebuilt',
  'crew-tank':'Members of a local paid crew in front of a water tank they installed'
};
// Extra text for the three program pages (education, water, jobs).
const features = {
  education:{photo:'school-children',detail:'classroom-kids',heading:'How a school fee gets paid',body:'Families in the Solomon Islands pay school fees from nursery through Form 7, the final year of secondary school. When a family needs help, a field officer works with the school to register the child and pay the fee.',follow:'The officer photographs the receipt for the Honiara office. Approved school-fee payments contribute their recorded student counts to the public results. The office keeps the receipt and the child’s details private.',gift:'Support education'},
  water:{photo:'tank-family',detail:'station-work',heading:'Water at home',body:'A crew builds a base for the rainwater tank and fits a tap so the family can collect water at home. A full water and sanitation station also includes a toilet, shower and sink.',follow:'The crew photographs the finished work. Staff in Honiara check the installation report before publishing it.',gift:'Support water and housing'},
  jobs:{photo:'business-class',detail:'crew-tank',heading:'Why start with a job?',body:'The association first offered small loans to people starting businesses. Many borrowers had never held a paid job, and most of the businesses didn’t last.',follow:'A paid job gives someone a wage while they learn the day-to-day work. Monthly reports show how many people each business employs and whether its sales cover its costs.',gift:'Support local jobs'}
};
// The three "who are you?" choices on the Get Involved page.
const audiences=[
  {type:'Donor',title:'I’m giving as an individual',description:'Choose a program you’d like to support.'},
  {type:'University',title:'I represent a university',description:'Apply for a student project or propose your own.'},
  {type:'Business',title:'I represent a business',description:'Offer funding or tell us what your company can supply.'}
];
// Heading and intro text the contact form shows for each type of person.
const inquiryCopy = {
  Donor:['Arrange a gift','Tell the Honiara team how you’d like to help.'],
  'Institutional funder':['Discuss funding','Tell us what your organization funds and which documents you need from us.'],
  University:['Contact us about a student project','Choose an open project or describe your team’s idea.'],
  Business:['Offer a business partnership','What could your company contribute? Tell us who to contact about your offer.'],
  'Volunteer / mentor':['Volunteer or mentor','Tell us what you’d like to teach or help with.']
};
const fs=require('node:fs');
const path=require('node:path');
const smallPhotos=Object.fromEntries(Object.keys(photos).map(key=>[
  key,fs.existsSync(path.join(__dirname,'../prototype/assets',key+'-small.webp'))?key+'-small':key
]));
module.exports={photos,smallPhotos,features,audiences,inquiryCopy};
