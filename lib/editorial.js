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
  education:{photo:'school',detail:'classroom-detail',heading:'The cost of a place in class',body:'School registration, uniforms and books can all stand between a child and the first day of term. Field officers work with families and schools to arrange support, from nursery through Form 7.',follow:'When an officer helps a family register, the payment receipt goes back to the office for review. A public result counts that payment. The receipt and the child’s details stay private.',gift:'Support education'},
  water:{photo:'wash-installation',detail:'station-work',heading:'From a tank to a working tap',body:'A tank is one part of a water point. Local crews build the base, install storage and fit a tap or washing station so families can collect water and wash closer to home.',follow:'The field team photographs the work on site. Office staff can use that evidence to check an installation before adding it to the public record.',gift:'Support water and housing'},
  jobs:{photo:'business-class',detail:'enterprise-detail',heading:'A wage while learning a trade',body:'SRCA began with microloans. The founders found that taking on a loan before learning to run a business put too much pressure on people starting out. Today their approach starts with paid work.',follow:'Small business classes give people time to learn about costs, customers and daily operations. Monthly field reports help the team follow employment, hours worked and how much of its costs a business can cover.',gift:'Support local jobs'}
};
const atlasStops=[
  {province:'Guadalcanal',x:55.5,y:57.6,photo:'school',title:'A place in the classroom',body:'School fees, uniforms and books help children start the term.',slug:'education',link:'Explore education'},
  {province:'Western',x:21.2,y:37,photo:'rainwater',title:'Water closer to home',body:'Tanks and taps put a place to collect and wash with water within reach.',slug:'water',link:'Explore water and housing'},
  {province:'Malaita',x:64.3,y:48.5,photo:'business-class',title:'A first paid job',body:'Paid work and small business classes give people a chance to learn on the job.',slug:'jobs',link:'Explore local jobs'}
];
const audiences=[
  {type:'Donor',title:'I’m giving as an individual',description:'Choose a program and talk to the team about a gift.'},
  {type:'University',title:'I represent a university',description:'Bring a student team or propose a research project.'},
  {type:'Business',title:'I represent a business',description:'Offer funding, materials or skills through your company.'}
];
module.exports={photos,features,atlasStops,audiences};
