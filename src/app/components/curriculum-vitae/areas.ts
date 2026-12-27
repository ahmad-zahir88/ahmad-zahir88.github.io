import { PlanetLook } from '../planet/planet-look';
import { PatchDesign } from '../patch/patch.component';

export interface Role {
    title: string;
    org: string;
    when: string;
    points?: { icon: PointIcon; text: string }[];
}

export type PointIcon = 'certificate' | 'search' | 'shield';

export interface Certificate {
    name: string;
    when: string;
    url: string; // where it can be verified
    patch: PatchDesign;
}

export interface Project {
    name: string;
    about: string;
    art: 'satellite' | 'city';
    url?: string;
}

// One side of a planet. Sliding the planet round moves on to the next.
export type Face =
    | { name: string; kind: 'roles'; roles: Role[] }
    | { name: string; kind: 'projects'; projects: Project[] }
    | { name: string; kind: 'stack'; tools: string[] }
    | { name: string; kind: 'patches'; certificates: Certificate[] };

// A planet is an area of life. Add one here and it joins the route.
export interface Area {
    id: string;
    name: string;
    faces: Face[];
    look: PlanetLook;
    orbit: string; // see FlightComponent: from, to, roll, pace
}

const FIRM = 'Government-accredited Tech Firm';

// Also shown under About me.
export const AWS_SECURITY: Certificate = {
    name: 'AWS Certified Security – Specialty', when: 'Jun 2026',
    url: 'https://www.credly.com/badges/6a6f6106-186b-41c3-b746-5dda8a2fa774/public_url',
    patch: { above: 'AWS SECURITY', below: 'SPECIALTY', motif: 'shield', field: '#10243a', edge: '#ff7a2f', thread: '#ffe066' }
};

export const AREAS: Area[] = [
    {
        id: 'security',
        name: 'Cyber Security',
        faces: [
            {
                name: 'Experience',
                kind: 'roles',
                roles: [{
                    title: 'Information Security Lead', org: FIRM, when: 'Oct 2025 – Present',
                    points: [
                        { icon: 'certificate', text: 'Helped take the company to ISO 27001 certification (Apr 2026)' },
                        { icon: 'search', text: 'Vulnerability assessments, penetration testing and secure code review' },
                        { icon: 'shield', text: 'Linux and AWS hardening, with alert monitoring and triage' }
                    ]
                }]
            },
            {
                name: 'Certifications',
                kind: 'patches',
                certificates: [
                    AWS_SECURITY,
                    {
                        name: 'AWS Certified Solutions Architect – Associate', when: 'Feb 2026',
                        url: 'https://www.credly.com/badges/7d886642-4d31-407c-96a7-b6e9c37e9888/public_url',
                        patch: { above: 'SOLUTIONS ARCHITECT', below: 'ASSOCIATE', motif: 'blocks', field: '#1d56ad', edge: '#f4efe6', thread: '#f4efe6' }
                    },
                    {
                        name: 'Udacity Ethical Hacking Nanodegree', when: 'Aug 2025',
                        url: 'https://www.udacity.com/certificate/e/ea948d34-f938-11ef-9fc8-1b5321f1a9a7',
                        patch: { above: 'ETHICAL HACKING', below: 'NANODEGREE', motif: 'prompt', field: '#11804a', edge: '#10243a', thread: '#d9fff6' }
                    },
                    {
                        name: 'ISC2 Certified in Cybersecurity (CC)', when: 'Sep 2024',
                        url: 'https://www.credly.com/badges/debc0638-d65e-489d-a8ec-0140f49e6bc2/public_url',
                        patch: { above: 'CYBERSECURITY', below: 'ISC2 CC', motif: 'padlock', field: '#b8352f', edge: '#ffe066', thread: '#fff3d6' }
                    }
                ]
            },
            {
                name: 'Tools',
                kind: 'stack',
                tools: ['Burp Suite', 'Nmap', 'Metasploit', 'Wazuh', 'Prowler', 'Semgrep']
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
        id: 'software',
        name: 'Web Development',
        faces: [
            {
                name: 'Experience',
                kind: 'roles',
                roles: [
                    { title: 'Software Engineer', org: FIRM, when: 'Jun 2022 – Present' },
                    { title: 'Frontend Web Dev @ BMCA', org: 'ANU TechLauncher', when: 'Feb 2021 – Nov 2021' },
                    { title: 'Freelance Web Developer', org: '', when: '2019 – 2020' }
                ]
            },
            {
                name: 'Projects',
                kind: 'projects',
                projects: [
                    {
                        name: 'Cool Cities: Southeast Asia', art: 'city', url: 'https://coolcities-sea.com/',
                        about: 'Website for a project that helps Southeast Asian cities cool down, built with Angular.'
                    },
                    {
                        name: 'This Website', art: 'satellite',
                        about: 'Animated portfolio built with Angular, TypeScript and SCSS, deployed to GitHub Pages with GitHub Actions.'
                    }
                ]
            },
            {
                name: 'Stack',
                kind: 'stack',
                tools: ['Angular', 'Angular Material', 'PHP', 'Laravel', 'Python']
            }
        ],
        look: {
            surface: 'terraced',
            colors: ['#0d5546', '#14794f', '#2f9b55', '#69b956', '#a9d160', '#e2e88e'],
            air: '#8fe3a8',
            roll: 14,
            seconds: 50,
            // One for each tool in the stack.
            moons: ['#e2483d', '#ff7a2f', '#9fd4ff', '#f6c56b', '#f4efe6']
        },
        orbit: '235,490,14,1'
    },
    {
        id: 'ai',
        name: 'AI\u00a0&\u00a0ML',
        faces: [
            {
                name: 'Background',
                kind: 'roles',
                roles: [
                    { title: 'Machine Learning Specialisation', org: 'Australian National University', when: '2020 – 2023' },
                    { title: 'Future AWS Agent Engineer', org: 'Scholarship Grantee', when: '2026' }
                ]
            },
            {
                name: 'Stack',
                kind: 'stack',
                tools: ['Python', 'AWS Bedrock', 'PyTorch', 'NumPy', 'Pandas']
            }
        ],
        look: {
            surface: 'banded',
            colors: ['#f2b07c', '#de6b4a', '#b8352f', '#f6d3a4', '#5b1524', '#d9573f', '#8f1f2b', '#e58a5c'],
            air: '#ff9a76',
            roll: -12,
            seconds: 56,
            ring: { style: 'beads', color: '#f6c56b' }
        },
        orbit: '40,465,-12,1'
    }
];
