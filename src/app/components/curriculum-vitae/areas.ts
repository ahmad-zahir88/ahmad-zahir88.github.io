import { PlanetLook } from '../planet/planet-look';
import { PatchDesign } from '../patch/patch.component';

export interface Role {
    title: string;
    org: string;
    when: string;
    points?: string[];
}

export interface Certificate {
    name: string;
    when: string;
    patch: PatchDesign;
}

// One side of a planet. Turning the planet moves on to the next.
export type Face =
    | { name: string; kind: 'roles'; roles: Role[] }
    | { name: string; kind: 'projects'; projects: { name: string; about: string }[] }
    | { name: string; kind: 'stack'; shelves: { use: string; tools: string[] }[] }
    | { name: string; kind: 'patches'; certificates: Certificate[] };

// A planet is an area of life. Add one here and it joins the route.
export interface Area {
    id: string;
    name: string;
    now: Role[]; // what shows beside the planet, before landing
    faces: Face[];
    look: PlanetLook;
    orbit: string; // see FlightComponent: from, to, roll, pace
}

const FIRM = 'Government-accredited Tech Firm';

export const AREAS: Area[] = [
    {
        id: 'work',
        name: 'Software & Security',
        now: [
            { title: 'Information Security Lead', org: FIRM, when: 'Oct 2025 - Present' },
            { title: 'Software Engineer', org: FIRM, when: 'Jun 2022 - Present' }
        ],
        faces: [
            {
                name: 'Experience',
                kind: 'roles',
                roles: [
                    {
                        title: 'Information Security Lead', org: FIRM, when: 'Oct 2025 - Present',
                        points: [
                            'Led ISO 27001 implementation to certification (Apr 2026)',
                            'Secure code review, penetration testing, AWS hardening'
                        ]
                    },
                    { title: 'Software Engineer', org: FIRM, when: 'Jun 2022 - Present' },
                    { title: 'Participant & FWD (Host: BMCA)', org: 'ANU TechLauncher', when: 'Feb 2021 - Nov 2021' },
                    { title: 'Freelance Web Developer', org: '', when: '2019 - 2020' }
                ]
            },
            {
                name: 'Projects',
                kind: 'projects',
                projects: [{
                    name: 'This Website',
                    about: 'Animated portfolio built with Angular, TypeScript and SCSS, deployed to GitHub Pages with GitHub Actions.'
                }]
            },
            {
                name: 'Stack',
                kind: 'stack',
                shelves: [
                    { use: 'Build', tools: ['PHP', 'Laravel', 'Python', 'Angular', 'TypeScript', 'JavaScript', 'MySQL', 'Java', 'Node.js'] },
                    { use: 'Review', tools: ['Semgrep', 'Psalm'] },
                    { use: 'Test', tools: ['Burp Suite', 'Nmap', 'Metasploit', 'Prowler'] },
                    { use: 'Harden', tools: ['AWS EC2', 'ALB', 'WAF'] },
                    { use: 'Monitor', tools: ['Wazuh SIEM'] }
                ]
            },
            {
                name: 'Certifications',
                kind: 'patches',
                certificates: [
                    {
                        name: 'AWS Certified Security – Specialty', when: 'Jun 2026',
                        patch: { above: 'AWS SECURITY', below: 'SPECIALTY', motif: 'shield', field: '#10243a', edge: '#ff7a2f', thread: '#ffe066' }
                    },
                    {
                        name: 'AWS Certified Solutions Architect – Associate', when: 'Feb 2026',
                        patch: { above: 'SOLUTIONS ARCHITECT', below: 'ASSOCIATE', motif: 'blocks', field: '#1d56ad', edge: '#f4efe6', thread: '#f4efe6' }
                    },
                    {
                        name: 'Udacity Ethical Hacking Nanodegree', when: 'Aug 2025',
                        patch: { above: 'ETHICAL HACKING', below: 'NANODEGREE', motif: 'prompt', field: '#11804a', edge: '#10243a', thread: '#d9fff6' }
                    },
                    {
                        name: 'ISC2 Certified in Cybersecurity (CC)', when: 'Sep 2024',
                        patch: { above: 'CYBERSECURITY', below: 'ISC2 CC', motif: 'padlock', field: '#b8352f', edge: '#ffe066', thread: '#fff3d6' }
                    }
                ]
            }
        ],
        look: {
            surface: 'networked',
            colors: ['#0c2f74', '#1d56ad', '#4c8be0', '#8dbcf2'],
            air: '#6fb4ff',
            roll: -16,
            seconds: 44,
            ring: { style: 'plates', color: '#9fd4ff' }
        },
        orbit: '130,-270,-16,1.75'
    },
    {
        id: 'videography',
        name: 'Videography',
        now: [{ title: 'Director of Photography', org: 'Renata Films', when: 'Jun 2019' }],
        faces: [
            {
                name: 'Renata Films',
                kind: 'roles',
                roles: [{ title: 'Director of Photography', org: 'Renata Films', when: 'Jun 2019' }]
            },
            {
                name: 'Salam UI',
                kind: 'roles',
                roles: [{ title: 'Vice Head of Video Production Team', org: 'Salam UI', when: 'Jan 2020 - Dec 2020' }]
            }
        ],
        look: {
            surface: 'banded',
            colors: ['#f2b07c', '#de6b4a', '#b8352f', '#f6d3a4', '#5b1524', '#d9573f', '#8f1f2b', '#e58a5c'],
            air: '#ff9a76',
            roll: 14,
            seconds: 56,
            ring: { style: 'film', color: '#f6c56b' }
        },
        orbit: '235,490,14,1'
    }
];
