import { createHash } from 'node:crypto';
import yaml from 'js-yaml';
const { load: parse, dump } = yaml;

const BEHAVIOR_FIELDS = ['prompts', 'tools', 'model', 'limits', 'policy'];

export function parseBundleYaml(yamlText) {
  const doc = parse(yamlText);
  if (!doc || typeof doc !== 'object') throw new Error('bundle.yaml: invalid document');
  if (!doc.metadata || !doc.metadata.name) throw new Error('bundle.yaml: metadata.name is required');
  if (!doc.metadata.version) throw new Error('bundle.yaml: metadata.version is required');
  if (!doc.prompts || typeof doc.prompts !== 'object') throw new Error('bundle.yaml: prompts is required');
  if (!doc.model || !doc.model.id) throw new Error('bundle.yaml: model.id is required');
  const bundle = {
    metadata: {
      name: String(doc.metadata.name),
      version: String(doc.metadata.version),
      description: doc.metadata.description ? String(doc.metadata.description) : '',
      owner: doc.metadata.owner ? String(doc.metadata.owner) : ''
    },
    prompts: doc.prompts || {},
    tools: Array.isArray(doc.tools) ? doc.tools : [],
    model: doc.model,
    limits: doc.limits || {},
    policy: doc.policy || { refs: [], eval_threshold: 0.8 }
  };
  return bundle;
}

export function toYaml(bundle) {
  return dump(bundle, { lineWidth: 120, noRefs: true, quotingType: '"' });
}

export function canonicalJson(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']';
  const keys = Object.keys(value).sort();
  return '{' + keys.map(k => JSON.stringify(k) + ':' + canonicalJson(value[k])).join(',') + '}';
}

export function computeContentHash(bundle) {
  const components = {};
  for (const f of BEHAVIOR_FIELDS) components[f] = bundle[f] ?? null;
  const canonical = canonicalJson(components);
  return createHash('sha256').update(canonical).digest('hex');
}

export function validateBundle(bundle) {
  const errors = [];
  if (!bundle.metadata?.name) errors.push('metadata.name required');
  if (!bundle.metadata?.version) errors.push('metadata.version required');
  if (!bundle.prompts) errors.push('prompts required');
  if (!bundle.model?.id) errors.push('model.id required');
  if (typeof bundle.policy?.eval_threshold !== 'undefined' && (typeof bundle.policy.eval_threshold !== 'number' || bundle.policy.eval_threshold < 0 || bundle.policy.eval_threshold > 1)) {
    errors.push('policy.eval_threshold must be a number between 0 and 1');
  }
  return errors;
}

export const BEHAVIOR_FIELDS_LIST = BEHAVIOR_FIELDS;