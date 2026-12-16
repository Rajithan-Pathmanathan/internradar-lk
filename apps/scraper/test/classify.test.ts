// Classifier rules, table-driven with REAL titles/locations seen on our sources (2026-12-16).
import assert from "node:assert/strict";
import { test } from "node:test";
import { categoryOf, classify, inScopeLocation, roleTypeOf, skillsOf, workModeOf } from "../src/pipeline/classify.ts";
import type { NormalizedJob } from "../src/sources/types.ts";

const ROLES: [string, string][] = [
  ["DevOps Intern", "Intern"],
  ["Intern - Security Operations Center", "Intern"],
  ["Intern Associate DevOps Engineer", "Intern"], // intern wins over "associate"
  ["Intern - Associate Engineer", "Intern"],
  ["Software Engineering Internship", "Intern"],
  ["Interns - Network, Network Security & Cyber Security", "Intern"],
  ["IT Help Desk - Intern (2)", "Intern"],
  ["Industrial Training - Network Engineering", "Intern"],
  ["Undergraduate Placement - IT", "Intern"],
  ["DevOps Trainee", "Trainee"],
  ["IT Trainee - Cyber Security (1)", "Trainee"],
  ["Finance Trainees - Matara", "Trainee"],
  ["Trainee Network Technician", "Trainee"],
  ["Graduate Trainee - IT", "Excluded"],
  ["Graduate Associate (DevOps)", "Excluded"],
  ["Senior Associate", "Excluded"],
  ["Associate DevOps Engineer", "Excluded"],
  ["Junior DevOps Engineer", "Excluded"],
  ["Senior Lead - DevOps", "Excluded"],
  ["Internal Auditor", "Excluded"], // "internal" is not "intern"
];
for (const [title, expected] of ROLES) test(`role: ${title} → ${expected}`, () => assert.equal(roleTypeOf(title), expected));

const CATEGORIES: [string, string, string?][] = [
  ["DevOps Intern", "CloudDevOps"],
  ["Azure DevOps Analyst", "CloudDevOps"],
  ["Senior Cloud Solutions Architect", "CloudDevOps"],
  ["Intern - Site Reliability Engineering", "SRE"],
  ["Observability Support Engineer - Trust & Intelligence", "SRE"],
  ["Intern - Security Operations Center", "CybersecuritySOC"],
  ["Threat Hunter - L1", "CybersecuritySOC"],
  ["Intern - Offensive Security", "CybersecuritySOC"],
  ["Associate Engineer - Application Security", "CybersecuritySOC"],
  ["Palo Alto L3 Security Engineer", "CybersecuritySOC"],
  ["IT Trainee - Cyber Security (1)", "CybersecuritySOC"],
  ["Head of SOC", "CybersecuritySOC"],
  ["Linux Systems Administrator (DevOps)", "SysAdmin"],
  ["Intern - System Administrator", "SysAdmin"],
  ["IT Support Specialist - Colombo", "SysAdmin"],
  ["IT Help Desk - Intern (2)", "SysAdmin"],
  ["IT Intern", "SysAdmin"],
  ["Intern - IT (1)", "SysAdmin"],
  ["IT Infrastructure Intern", "SysAdmin"],
  ["Trainee IP Network Engineer", "SysAdmin"],
  ["Intern - Information Technology", "SysAdmin"],
  ["Interns – ICT", "SysAdmin"],
  ["Senior Engineer – Networking - Managed Services (Fixed Term)", "SysAdmin"],
  ["Intern - Managed Services", "SysAdmin"],
  ["Engineer - Systems Support - Managed Services (Fixed Term)", "SysAdmin"],
  // not our domains
  ["Software Engineering Internship", "Other"],
  ["Intern - Software Developer", "Other"],
  ["Quality Assurance Intern", "Other"],
  ["Data Science Internship", "Other"],
  ["Intern - Business Analyst", "Other"],
  ["Graphic Designer - Negombo", "Other"],
  ["HR Intern", "Other"],
  ["Security Guard", "Other"], // physical security
  ["Intern - Legal", "Other"],
  ["Intern - Project Management", "Other", "infrastructure and network projects, security reviews"],
  ["Management Trainee", "Other", "network infrastructure support"],
  ["Intern - Implementation & Support", "Other", "security and network"],
  // description decides only when the title is neutral
  ["Intern - Group Service Delivery", "SysAdmin", "monitor the network and support infrastructure incidents"],
  ["Intern - Software Developer", "Other", "you will deploy with docker on aws cloud"], // title says software → stays Other
];
for (const [title, expected, text] of CATEGORIES) {
  test(`category: ${title} → ${expected}`, () => assert.equal(categoryOf(title, text), expected));
}

const LOCATIONS: [string, boolean][] = [
  ["Colombo", true],
  ["Colombo 7", true],
  ["Colombo 02", true],
  ["Wellawatte, Colombo 00600, Sri Lanka", true],
  ["Dehiwala, Dehiwala-Mount Lavinia, Sri Lanka", true],
  ["Nugegoda, Sri Lanka", true],
  ["Malabe", true],
  ["Mattakkuliya", true],
  ["Colombo, Kalutara, Kandy +1", true], // one of several is Colombo
  ["IND-Bangalore-A, RMZ Infinity, India; Colombo, Sri Lanka", true],
  ["Colombo (HO/ Switch Building - 3rd Floor)", true],
  ["Sri Lanka", true], // names no town → keep
  ["Island-wide", true],
  ["", true],
  ["Sysco LABS - Sri Lanka", true],
  ["Virtual, LKA, Sri Lanka", true],
  ["Gampaha", true], // district → kept (owner decision)
  ["Gampaha, Western Province", true],
  ["Western Province, Sri Lanka", true],
  ["Kalutara, Western Province", false],
  ["Kandy", false],
  ["Panadura", false],
  ["Galle", false],
  ["Jaffna", false],
  ["Peliyagoda, Sri Lanka", false],
  ["Ratmalana", false],
];
for (const [loc, expected] of LOCATIONS) test(`location: "${loc}" → ${expected}`, () => assert.equal(inScopeLocation(loc), expected));

test("workModeOf", () => {
  assert.equal(workModeOf("This is a hybrid role"), "Hybrid");
  assert.equal(workModeOf("Work from home is possible"), "Remote");
  assert.equal(workModeOf("remote monitoring of servers"), "Unknown"); // "remote" alone is not a work mode
  assert.equal(workModeOf("on-site at our Colombo office"), "OnSite");
});

test("skillsOf", () => {
  assert.deepEqual(skillsOf("Familiarity with Nmap and Wireshark, scripting in Python/Bash, Linux"), ["Linux", "Python", "Bash", "Wireshark", "Nmap"]);
});

const job = (over: Partial<NormalizedJob>): NormalizedJob => ({
  title: "DevOps Intern", company: "X", category: "CloudDevOps", roleType: "Intern", location: "Colombo", workMode: "Unknown",
  postedDate: null, closingDate: null, skills: ["Docker"], source: "t", applyUrl: "u", sourceUrl: "u", rawId: "1", ...over,
});

test("classify keeps an in-scope job and merges skills without duplicates", () => {
  const v = classify(job({ description: "docker, kubernetes and linux" }));
  assert.equal(v.dropReason, null);
  assert.deepEqual(v.job.skills, ["Docker", "Linux", "Kubernetes"]);
});

test("classify drops remote, out-of-area and off-domain jobs", () => {
  assert.equal(classify(job({ workMode: "Remote" })).dropReason, "remote");
  assert.equal(classify(job({ location: "Remote" })).dropReason, "remote"); // location says Remote
  assert.equal(classify(job({ location: "Kandy" })).dropReason, "location");
  // district-only location, town in the title (XpressJobs)
  assert.equal(classify(job({ title: "Interns – ICT | Wattala", location: "Gampaha, Western Province" })).dropReason, null);
  assert.equal(classify(job({ category: "Other" })).dropReason, "domain");
});

test("classify keeps Excluded roles (stored, hidden in the dashboard)", () => {
  assert.equal(classify(job({ roleType: "Excluded" })).dropReason, null);
});
