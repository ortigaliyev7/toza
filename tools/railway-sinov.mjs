// Sinov APK uchun: Railway'da «toza-sinov» xizmatini tayyorlaydi (bo'lmasa yaratadi),
// o'zgaruvchilarni asosiy xizmatdan nusxalaydi va railway.app manzilini qaytaradi.
// Railway GraphQL API, loyiha tokeni (RAILWAY_TOKEN) bilan. Chiqish: GITHUB_OUTPUT ga host=...
import fs from 'node:fs';

const TOKEN = process.env.RAILWAY_TOKEN, MAIN = process.env.MAIN || 'toza', SVC = process.env.SVC || 'toza-sinov';
if(!TOKEN) throw new Error('RAILWAY_TOKEN yo\'q');

async function gql(query, variables = {}) {
  const r = await fetch('https://backboard.railway.com/graphql/v2', {
    method: 'POST',
    headers: {'Content-Type': 'application/json', 'Project-Access-Token': TOKEN},
    body: JSON.stringify({query, variables})
  });
  const j = await r.json();
  if(j.errors) throw new Error(JSON.stringify(j.errors));
  return j.data;
}

const {projectToken: {projectId, environmentId}} = await gql('query { projectToken { projectId environmentId } }');
const services = (await gql('query($id: String!) { project(id: $id) { services { edges { node { id name } } } } }', {id: projectId}))
  .project.services.edges.map((e) => e.node);
const main = services.find((s) => s.name === MAIN);
if(!main) throw new Error(`«${MAIN}» xizmati topilmadi: ${services.map((s) => s.name).join(', ')}`);
let svc = services.find((s) => s.name === SVC);
if(!svc) {
  console.log(`«${SVC}» yo'q — yaratiladi`);
  svc = (await gql('mutation($i: ServiceCreateInput!) { serviceCreate(input: $i) { id name } }', {i: {projectId, environmentId, name: SVC}})).serviceCreate;
}

const vars = (await gql('query($p: String!, $e: String!, $s: String!) { variables(projectId: $p, environmentId: $e, serviceId: $s) }',
  {p: projectId, e: environmentId, s: main.id})).variables;
const copy = Object.fromEntries(Object.entries(vars).filter(([k]) => !k.startsWith('RAILWAY_')));
console.log('nusxalanadi:', Object.keys(copy).join(', '));
await gql('mutation($i: VariableCollectionUpsertInput!) { variableCollectionUpsert(input: $i) }',
  {i: {projectId, environmentId, serviceId: svc.id, variables: copy, skipDeploys: true}});

const doms = (await gql('query($p: String!, $e: String!, $s: String!) { domains(projectId: $p, environmentId: $e, serviceId: $s) { serviceDomains { domain } } }',
  {p: projectId, e: environmentId, s: svc.id})).domains.serviceDomains;
let host = doms[0]?.domain;
if(!host) host = (await gql('mutation($i: ServiceDomainCreateInput!) { serviceDomainCreate(input: $i) { domain } }',
  {i: {environmentId, serviceId: svc.id, targetPort: 8080}})).serviceDomainCreate.domain;

console.log(`Sinov sayti: https://${host}`);
if(process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `host=${host}\n`);
if(process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Sinov sayti: https://${host}\n`);
