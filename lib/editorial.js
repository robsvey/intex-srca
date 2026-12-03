// Site photography provided by SRCA. Atlas coordinates are editorial examples.
const photos = {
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
  malaita:'Coastal homes beside the water on Malaita'
};
const features = {
  education:{photo:'school',detail:'classroom-detail',heading:'How a school fee gets paid',body:'Families in the Solomon Islands pay school fees from nursery through Form 7, the final year of secondary school. When a family needs help, a field officer works with the school to register the child and pay the fee.',follow:'The officer photographs the receipt for the Honiara office. Once published, the report counts as one school-fee payment. The office keeps the receipt and the child’s details private.',gift:'Support education'},
  water:{photo:'wash-installation',detail:'station-work',heading:'Water at home',body:'A crew builds a base for the rainwater tank and fits a tap so the family can collect water at home. A full water and sanitation station also includes a toilet, shower and sink.',follow:'The crew photographs the finished work. Staff in Honiara check the installation report before publishing it.',gift:'Support water and housing'},
  jobs:{photo:'business-class',detail:'enterprise-detail',heading:'Why start with a job?',body:'The association first offered small loans to people starting businesses. Many borrowers had never held a paid job, and most of the businesses didn’t last.',follow:'A paid job gives someone a wage while they learn the day-to-day work. Monthly reports show how many people each business employs and whether its sales cover its costs.',gift:'Support local jobs'}
};
const atlasStops=[
  {province:'Guadalcanal',x:55.5,y:57.6,photo:'school',title:'Paying school fees',body:'Field officers help families register their children and pay the school fee.',slug:'education',link:'Explore education'},
  {province:'Western',x:21.2,y:37,photo:'rainwater',title:'Water closer to home',body:'Families can draw water from a tap beside their home.',slug:'water',link:'Explore water and housing'},
  {province:'Malaita',x:64.3,y:48.5,photo:'business-class',title:'A first paid job',body:'Employees earn a wage and learn how a local business runs.',slug:'jobs',link:'Explore local jobs'}
];
const audiences=[
  {type:'Donor',title:'I’m giving as an individual',description:'Choose a program you’d like to support.'},
  {type:'University',title:'I represent a university',description:'Apply for a student project or propose your own.'},
  {type:'Business',title:'I represent a business',description:'Offer funding or tell us what your company can supply.'}
];
const inquiryCopy = {
  Donor:['Arrange a gift','Which program would you like to support? Our team in Honiara will email you to discuss your gift.'],
  'Institutional funder':['Discuss funding','Tell us what your organization funds and which documents you need from us.'],
  University:['Contact us about a student project','Choose an open project or describe your team’s idea.'],
  Business:['Offer a business partnership','What could your company contribute? Tell us who to contact about your offer.'],
  'Volunteer / mentor':['Volunteer or mentor','Tell us what you’d like to teach or help with.']
};
module.exports={photos,features,atlasStops,audiences,inquiryCopy};
