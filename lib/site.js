const programs = [
  {slug:'education',name:'Education',title:'School fees from nursery to Form 7',summary:'Families and field officers work with schools to cover the costs of registration, uniforms and books.',image:'school',stat:'Children supported with school fees',historical:977,metric:'School-fee payments',gift:'Help a student register for school.'},
  {slug:'water',name:'Basic human needs',title:'Clean water and safer homes',summary:'Local crews build water tanks, handwashing stations and safer homes in partnership with communities.',image:'wash-installation',stat:'WASH stations installed',historical:105,metric:'Water installations',gift:'Help a crew bring clean water closer to home.'},
  {slug:'jobs',name:'Job creation',title:'A first job with room to grow',summary:'Paid work in local enterprises gives Solomon Islanders a wage, hands-on training and room to build new skills.',image:'business-class',stat:'Local staff (approx.)',historical:110,metric:'Employees in latest business reports',gift:'Support paid work and practical training.'}
];
const pages = {
 home:['Keep children in school. Bring clean water home.','Your gift backs Solomon Islanders who help families pay school fees, install water tanks and earn a living.'],
 about:['Rooted in the Solomon Islands','Solomon Rise & Care Association began in 2025. Based in Honiara, the local team works alongside families, schools and community leaders.'],
 work:['Our work','Three programs shaped by the needs that families and field teams see every day.'],
 impact:['The work behind the numbers','Explore reviewed field records by province. Locations are shown at province level to protect families.'],
 accountability:['Accountability','See how field evidence becomes a published result and which figures the founders reported separately.'],
 businesses:['Our businesses','Local enterprises combine employment and practical skills. Each published profile traces its results to reviewed reports.'],
 partner:['How would you like to help?','Choose how you’re joining us. We’ll connect you with the team in Honiara.'],
 university:['University project board','Explore open problems proposed by the team and apply to work with a community partner.'],
 contact:['Contact the team','Tell us about your idea, partnership or question. The Honiara team will follow up by email.'],
 privacy:['Privacy and consent','We use the information you submit to respond to your inquiry. Field evidence stays private until staff verify permission for public use.'],
 brand:['Brand resources','Download the Solomon Rise & Care Association logo for screen or print.'],
 ...Object.fromEntries(programs.map(p=>[p.slug,[p.title,p.summary]]))
};
const roleTypes=['Donor','Institutional funder','University','Business','Volunteer / mentor','Other'];
const stages=['New','Contacted','In conversation','Partner/Donor','Closed'];
module.exports={programs,pages,roleTypes,stages};
