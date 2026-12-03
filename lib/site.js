const programs = [
  {slug:'education',name:'Education',title:'School fees from preschool through high school',summary:'Field officers help families pay school fees from nursery to Form 7, the last year of high school. Children can also get uniforms and school supplies.',image:'school-children',stat:'Children supported with school fees',historical:977,metric:'School-fee payments',gift:'Help a student register for school.'},
  {slug:'water',name:'Basic human needs',title:'Clean water and safer homes',summary:'Local crews install water tanks at family homes and repair houses for widows, single parents and older people.',image:'wash-station',stat:'Water and sanitation stations built',historical:105,metric:'Water installations',gift:'Help a crew bring clean water closer to home.'},
  {slug:'jobs',name:'Job creation',title:'A first paid job',summary:'Solomon Islanders earn a wage while they learn how to run a business.',image:'business-class',stat:'Local staff (approx.)',historical:110,metric:'Employees in latest business reports',gift:'Support paid work and practical training.'}
];
const pages = {
 home:['Keep children in school. Bring clean water home.','In the Solomon Islands, your gift can cover a child’s school fees or help a local crew install a water tank at a family’s home.'],
 about:['Our story','Solomon Islanders run the association from Honiara. Field officers pay school fees, local crews bring water home, and our job program gives people a first wage.'],
 work:['Our work','Our field officers help families pay for school. Local crews build water stations and repair homes, and our job program gives people a way to earn while they learn.'],
 impact:['Our impact','See SRCA’s results for education, water and local employment in the Solomon Islands.'],
 accountability:['Accountability','Find our registration details, how our committee oversees spending, and the program figures behind our reports.'],
 businesses:['Our businesses','Our goal is for local businesses to earn enough to keep paying their staff. We compare each business’s revenue with its operating costs.'],
 partner:['How would you like to help?','You can give as an individual or get in touch on behalf of your university or business.'],
 university:['University projects','Apply for a project listed here, or tell the Honiara team what your students would like to work on.'],
 contact:['Contact the team','Send your question to our Honiara office. We’ll reply by email.'],
 privacy:['Privacy and consent','We use your contact details to reply to your message. You can choose whether to receive program updates.'],
 brand:['Brand resources','Download the Solomon Rise & Care Association logo for screen or print.'],
 ...Object.fromEntries(programs.map(p=>[p.slug,[p.title,p.summary]]))
};
const roleTypes=['Donor','Institutional funder','University','Business','Volunteer / mentor','Other'];
const giftBudgets=[
  {amount:'$2,500',purpose:'Ask about fees and supplies for the next school term.'},
  {amount:'$10,000',purpose:'Request a site budget for water or housing.'},
  {amount:'$25,000',purpose:'Explore a phased proposal across programs.'}
];
const donorSupport=['Funding','In-kind donation'];
const stages=['New','Contacted','In conversation','Partner/Donor','Closed'];
module.exports={programs,pages,roleTypes,donorSupport,giftBudgets,stages};
