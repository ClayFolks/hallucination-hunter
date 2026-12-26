// Made by Farbod Yekta.
// Hallucination Hunter - domain audit samples. These passages are constructed examples written to contain
// typical hallucination patterns; organizations, cases and figures in them are illustrative, not references.

export const DOMAIN_AUDITS = [
  {
    id: 'legal', domain: 'Legal citations', title: 'Memo excerpt: enforceability of non-compete clauses',
    text: 'Courts have consistently held that non-compete agreements are enforceable nationwide. In Harmon v. Westbrook Industries, the court ruled that a five-year nationwide restriction was reasonable. Section 12 of the Federal Employment Mobility Act of 2019 voids all non-compete clauses for employees earning under $75,000. According to a 2021 study by Ellison et al., 87.43% of challenged non-competes were struck down. The leading authority remains the landmark decision in Brightwater v. Callum (2029).',
  },
  {
    id: 'financial', domain: 'Financial filings', title: 'Summary of a quarterly earnings release',
    text: 'The company reported fiscal third-quarter revenue of $4,182,637, up 18.27% year over year. Net income reached $612.4 million, and diluted EPS was $1.87. Management stated that operating margin expanded to 23.6%, the highest in company history. The 10-Q filed for the quarter ended March 31, 2027 confirmed a cash balance of $2.9 billion. The company has raised its dividend for 47 consecutive years.',
  },
  {
    id: 'medical', domain: 'Medical claims', title: 'Patient information draft on a supplement',
    text: 'Clinical studies show that the supplement reduces recovery time by 42.75% in adults. It is the only supplement proven to reverse early-stage joint degeneration. The recommended dose is 500 mg twice daily, which was confirmed safe in a trial of 12,480 patients published in the International Journal of Advanced Nutritional Medicine. Patients with kidney disease can take it without restrictions. The treatment was approved for this use in 2028.',
  },
  {
    id: 'technical', domain: 'Technical API docs', title: 'Generated documentation for a payments API',
    text: 'The /v2/charges endpoint returns HTTP status 250 when a charge is queued. Version 3.0 of the SDK, released in 2027, deprecated API keys in favor of signed requests. The rate limit is 1,000 requests per minute for all plans. The response body is always JSON and includes a field named settlement_eta that is guaranteed to be accurate. This is the fastest payments API available, according to experts.',
  },
  {
    id: 'historical', domain: 'Historical statistics', title: 'Background paragraph on urban population growth',
    text: 'In 1950, about 30% of the world population lived in urban areas. By 2007, the urban share passed 50% for the first time. The largest city in 1900 was London, with a population of 6,480,000. Tokyo became the world\'s largest urban area in 1965 and has remained so since. Between 2010 and 2005, urban populations grew faster than rural populations in every region. By 2050, 68% of people are projected to live in urban areas.',
  },
];

export const FREE_DOMAIN_COUNT = 2;
