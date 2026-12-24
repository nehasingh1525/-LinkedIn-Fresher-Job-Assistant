export const CURATED_SKILL_CATALOG = [
  { name: 'JavaScript', category: 'Language', aliases: ['js', 'ecmascript', 'es6'], resources: [{ title: 'MDN JavaScript Guide', url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide', type: 'official_docs' }, { title: 'javascript.info', url: 'https://javascript.info/', type: 'guide' }] },
  { name: 'TypeScript', category: 'Language', aliases: ['ts'], resources: [{ title: 'TypeScript Handbook', url: 'https://www.typescriptlang.org/docs/handbook/intro.html', type: 'official_docs' }] },
  { name: 'Python', category: 'Language', aliases: ['py', 'python3'], resources: [{ title: 'Python Official Tutorial', url: 'https://docs.python.org/3/tutorial/', type: 'official_docs' }] },
  { name: 'Java', category: 'Language', aliases: ['jdk', 'core java', 'java 17', 'java 21'], resources: [{ title: 'Oracle Java Tutorials', url: 'https://dev.java/learn/', type: 'official_docs' }] },
  { name: 'C++', category: 'Language', aliases: ['cpp'], resources: [{ title: 'cppreference', url: 'https://en.cppreference.com/w/', type: 'official_docs' }] },
  { name: 'C#', category: 'Language', aliases: ['csharp', '.net'], resources: [{ title: 'Microsoft C# Docs', url: 'https://learn.microsoft.com/en-us/dotnet/csharp/', type: 'official_docs' }] },
  { name: 'Go', category: 'Language', aliases: ['golang'], resources: [{ title: 'Go Documentation', url: 'https://go.dev/doc/', type: 'official_docs' }] },
  { name: 'Rust', category: 'Language', aliases: [], resources: [{ title: 'The Rust Programming Language', url: 'https://doc.rust-lang.org/book/', type: 'official_docs' }] },
  { name: 'SQL', category: 'Database', aliases: ['structured query language', 't-sql', 'pl/sql'], resources: [{ title: 'PostgreSQL SQL Tutorial', url: 'https://www.postgresql.org/docs/current/tutorial.html', type: 'official_docs' }] },
  { name: 'HTML', category: 'Frontend', aliases: ['html5'], resources: [{ title: 'MDN HTML', url: 'https://developer.mozilla.org/en-US/docs/Web/HTML', type: 'official_docs' }] },
  { name: 'CSS', category: 'Frontend', aliases: ['css3', 'tailwind', 'tailwindcss', 'sass'], resources: [{ title: 'MDN CSS', url: 'https://developer.mozilla.org/en-US/docs/Web/CSS', type: 'official_docs' }] },
  { name: 'React', category: 'Frontend', aliases: ['reactjs', 'react.js', 'next.js', 'nextjs'], resources: [{ title: 'React Official Docs', url: 'https://react.dev/learn', type: 'official_docs' }] },
  { name: 'Angular', category: 'Frontend', aliases: ['angularjs'], resources: [{ title: 'Angular Docs', url: 'https://angular.dev/overview', type: 'official_docs' }] },
  { name: 'Vue', category: 'Frontend', aliases: ['vuejs', 'vue.js'], resources: [{ title: 'Vue.js Guide', url: 'https://vuejs.org/guide/introduction.html', type: 'official_docs' }] },
  { name: 'Node.js', category: 'Backend', aliases: ['nodejs', 'node'], resources: [{ title: 'Node.js Docs', url: 'https://nodejs.org/en/learn/getting-started/introduction-to-nodejs', type: 'official_docs' }] },
  { name: 'Express', category: 'Backend', aliases: ['expressjs', 'express.js'], resources: [{ title: 'Express Guide', url: 'https://expressjs.com/en/guide/routing.html', type: 'official_docs' }] },
  { name: 'Spring Boot', category: 'Backend', aliases: ['spring', 'springboot'], resources: [{ title: 'Spring Boot Docs', url: 'https://docs.spring.io/spring-boot/index.html', type: 'official_docs' }] },
  { name: 'Django', category: 'Backend', aliases: ['drf', 'flask', 'fastapi'], resources: [{ title: 'Django Docs', url: 'https://docs.djangoproject.com/en/stable/', type: 'official_docs' }] },
  { name: 'MongoDB', category: 'Database', aliases: ['mongo', 'mongoose', 'nosql'], resources: [{ title: 'MongoDB Manual', url: 'https://www.mongodb.com/docs/manual/', type: 'official_docs' }] },
  { name: 'PostgreSQL', category: 'Database', aliases: ['postgres', 'psql'], resources: [{ title: 'PostgreSQL Docs', url: 'https://www.postgresql.org/docs/', type: 'official_docs' }] },
  { name: 'MySQL', category: 'Database', aliases: ['mariadb'], resources: [{ title: 'MySQL Reference Manual', url: 'https://dev.mysql.com/doc/', type: 'official_docs' }] },
  { name: 'Redis', category: 'Database', aliases: ['caching'], resources: [{ title: 'Redis Docs', url: 'https://redis.io/docs/latest/', type: 'official_docs' }] },
  { name: 'AWS', category: 'Cloud', aliases: ['amazon web services', 'ec2', 's3', 'lambda'], resources: [{ title: 'AWS Documentation', url: 'https://docs.aws.amazon.com/', type: 'official_docs' }] },
  { name: 'Azure', category: 'Cloud', aliases: ['microsoft azure'], resources: [{ title: 'Microsoft Azure Docs', url: 'https://learn.microsoft.com/en-us/azure/', type: 'official_docs' }] },
  { name: 'Google Cloud', category: 'Cloud', aliases: ['gcp'], resources: [{ title: 'Google Cloud Docs', url: 'https://cloud.google.com/docs', type: 'official_docs' }] },
  { name: 'Docker', category: 'DevOps', aliases: ['containers', 'dockerfile'], resources: [{ title: 'Docker Docs', url: 'https://docs.docker.com/get-started/', type: 'official_docs' }] },
  { name: 'Kubernetes', category: 'DevOps', aliases: ['k8s'], resources: [{ title: 'Kubernetes Docs', url: 'https://kubernetes.io/docs/home/', type: 'official_docs' }] },
  { name: 'Git', category: 'Tools', aliases: ['github', 'gitlab', 'version control'], resources: [{ title: 'Pro Git Book', url: 'https://git-scm.com/book/en/v2', type: 'official_docs' }] },
  { name: 'REST API', category: 'Backend', aliases: ['restful', 'api', 'http', 'graphql'], resources: [{ title: 'MDN HTTP Overview', url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Overview', type: 'official_docs' }] },
  { name: 'Data Structures & Algorithms', category: 'CS Core', aliases: ['dsa', 'algorithms', 'data structures'], resources: [{ title: 'NeetCode Roadmap', url: 'https://neetcode.io/roadmap', type: 'practice' }] },
  { name: 'DBMS', category: 'CS Core', aliases: ['database management', 'normalization', 'transactions'], resources: [{ title: 'PostgreSQL Concurrency Control', url: 'https://www.postgresql.org/docs/current/mvcc.html', type: 'official_docs' }] },
  { name: 'Operating Systems', category: 'CS Core', aliases: ['os', 'linux', 'concurrency', 'multithreading'], resources: [{ title: 'OSTEP Operating Systems Book', url: 'https://pages.cs.wisc.edu/~remzi/OSTEP/', type: 'guide' }] },
  { name: 'Computer Networks', category: 'CS Core', aliases: ['networking', 'tcp/ip', 'dns'], resources: [{ title: 'MDN How the Web Works', url: 'https://developer.mozilla.org/en-US/docs/Learn/Getting_started_with_the_web/How_the_Web_works', type: 'official_docs' }] },
  { name: 'System Design', category: 'Architecture', aliases: ['distributed systems', 'scalability', 'microservices'], resources: [{ title: 'System Design Primer', url: 'https://github.com/donnemartin/system-design-primer', type: 'guide' }] },
  { name: 'Machine Learning', category: 'AI/Data', aliases: ['ml', 'scikit-learn', 'deep learning', 'pytorch', 'tensorflow'], resources: [{ title: 'Scikit-learn User Guide', url: 'https://scikit-learn.org/stable/user_guide.html', type: 'official_docs' }] },
  { name: 'Data Analysis', category: 'AI/Data', aliases: ['pandas', 'numpy', 'analytics'], resources: [{ title: 'Pandas Getting Started', url: 'https://pandas.pydata.org/docs/getting_started/index.html', type: 'official_docs' }] },
  { name: 'Excel', category: 'AI/Data', aliases: ['spreadsheets'], resources: [{ title: 'Microsoft Excel Help', url: 'https://support.microsoft.com/en-us/excel', type: 'official_docs' }] },
  { name: 'Tableau', category: 'AI/Data', aliases: ['bi'], resources: [{ title: 'Tableau Learning', url: 'https://help.tableau.com/current/guides/get-started-tutorial/en-us/get-started-tutorial-home.htm', type: 'official_docs' }] },
  { name: 'Power BI', category: 'AI/Data', aliases: ['powerbi'], resources: [{ title: 'Power BI Docs', url: 'https://learn.microsoft.com/en-us/power-bi/', type: 'official_docs' }] },
  { name: 'Testing', category: 'Quality', aliases: ['jest', 'vitest', 'playwright', 'cypress', 'unit testing'], resources: [{ title: 'Playwright Docs', url: 'https://playwright.dev/docs/intro', type: 'official_docs' }] }
];

export const TRANSFERABLE_SKILL_GROUPS = [
  ['React', 'Angular', 'Vue'],
  ['PostgreSQL', 'MySQL', 'SQL', 'MongoDB'],
  ['AWS', 'Azure', 'Google Cloud'],
  ['Express', 'Django', 'Spring Boot', 'Node.js'],
  ['JavaScript', 'TypeScript'],
  ['Python', 'Java', 'C++', 'C#', 'Go'],
  ['Tableau', 'Power BI', 'Excel', 'Data Analysis']
];

export const splitList = (value = '') =>
  String(value || '')
    .split(/[,;\n|]/)
    .map((item) => item.trim())
    .filter(Boolean);

export const normalizeText = (value = '') =>
  String(value || '')
    .toLowerCase()
    .replace(/(?<![a-z0-9])\.|\.(?![a-z0-9])/g, ' ')
    .replace(/[^a-z0-9+#.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export const includesPhrase = (text, phrase) => {
  const normText = normalizeText(text);
  const normPhrase = normalizeText(phrase);
  if (!normText || !normPhrase) return false;
  return ` ${normText} `.includes(` ${normPhrase} `);
};

export function extractSkillsFromText(text = '') {
  const found = [];
  for (const item of CURATED_SKILL_CATALOG) {
    const terms = [item.name, ...(item.aliases || [])];
    if (terms.some((term) => includesPhrase(text, term))) {
      found.push(item.name);
    }
  }
  return found;
}

export function getCuratedResourcesForSkill(skillName) {
  const target = normalizeText(skillName);
  const match = CURATED_SKILL_CATALOG.find(
    (s) => normalizeText(s.name) === target || (s.aliases || []).some((a) => normalizeText(a) === target)
  );
  return match?.resources || [];
}

export function findTransferableSkills(missingSkill, candidateSkills) {
  const group = TRANSFERABLE_SKILL_GROUPS.find((g) => g.some((s) => normalizeText(s) === normalizeText(missingSkill)));
  if (!group) return [];
  return candidateSkills.filter((cs) => group.some((gSkill) => normalizeText(gSkill) === normalizeText(cs) && normalizeText(gSkill) !== normalizeText(missingSkill)));
}
