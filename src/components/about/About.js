import React from 'react';
import { Link } from 'react-router-dom';
import './About.css';
import News from '../news/News';
import { Button } from '../ui/Button';
import { posts } from '../posts/Posts';
import LatestPostPopup from '../posts/LatestPostPopup';

const projects = [
    {
        name: 'senumo',
        url: 'https://senumo.com',
        year: 'Nov 2026 - Present',
        status: 'active',
        description: 'Email infrastructure for AI agents to manage outreach.',
    },
    {
        name: 'savenest',
        url: 'https://savenest.app',
        type: 'macOS app',
        year: '2026',
        status: 'active',
        role: 'Founder',
        description: 'A private, searchable home for tabs you don\'t want to lose.',
    },
    {
        name: 'www.learnedanyway.com',
        url: 'https://www.learnedanyway.com/',
        type: 'newsletter',
        year: '2025',
        status: 'active',
        description: 'Author · 700+ subscribers · ~27k views.',
    },
    {
        name: 'ai-calendar',
        url: 'https://ai-calendar.com',
        type: 'web app',
        year: '2025',
        status: 'closed',
        role: 'Founder',
        description: 'Reached 100 users and made the first $60.',
    },
    {
        name: 'hearify',
        type: 'startup',
        year: '2023',
        status: 'finished',
        role: 'Founder',
        description: 'Won AI HOUSE Camp and Student Startup Battle · raised a $5k grant.',
    },
];

const work = [
    {
        company: 'AiSDR',
        role: 'Software Engineer',
        years: '2023–2026',
        url: 'https://aisdr.com',
        description: 'Built an AI sales platform at a YC-backed startup.',
    },
    {
        company: 'Ideas Center UCU',
        role: 'Project Manager',
        years: '2024–2025',
        url: 'https://ideascenter.ucu.edu.ua/',
        description: 'Ran IdeasLab batches, mentored student startups, and built the center website.',
    },
    {
        company: 'Harmix',
        role: 'Machine Learning Engineer',
        years: '2023',
        description: 'Worked on music analysis and audio processing.',
    },
    {
        company: 'Micro Focus',
        role: 'Junior Software Engineer',
        years: '2021–2022',
        description: 'Built backend features for ALM Octane.',
    },
];

const writingPosts = posts
    .filter((post) => !post.unlisted && (post.externalUrl || post.substackUrl))
    .filter((post, index, items) => (
        items.findIndex((item) => (item.externalUrl || item.substackUrl) === (post.externalUrl || post.substackUrl)) === index
    ))
    .sort((a, b) => new Date(b.date) - new Date(a.date));

const recentPosts = writingPosts.slice(0, 4);

function ProjectItem({ project }) {
    const isWebLink = project.url?.startsWith('http');
    const isInactive = project.status !== 'active';
    const itemClassName = `about-list-item${isInactive ? ' about-list-item-inactive' : ''}`;
    const content = (
        <>
            <span className="about-list-line">
                <span className="about-list-title">{project.name}</span>
                {project.role && <span className="about-list-role">{project.role}</span>}
                <span className="about-list-dots" aria-hidden="true" />
                {project.type && <span className="about-list-meta">{project.type}</span>}
                <span className="about-list-year">{project.year}</span>
                <span className={`about-list-status about-list-status-${project.status}`}>
                    {isInactive ? `✓ ${project.status}` : project.status}
                </span>
            </span>
            <span className="about-list-description">
                {project.description}
            </span>
        </>
    );

    if (!project.url) {
        return <div className={`${itemClassName} about-list-item-static`}>{content}</div>;
    }

    return (
        <a
            className={itemClassName}
            href={project.url}
            target={isWebLink ? '_blank' : undefined}
            rel={isWebLink ? 'noreferrer' : undefined}
        >
            {content}
        </a>
    );
}

function About() {
    return (
        <div className='about-me-container'>
            <section className="about-hero">
                <h1><span aria-hidden="true">👋</span> hi, i&apos;m <strong>Dima</strong></h1>
                <figure className="about-quote">
                    <blockquote className="about-quote-text">
                        are you afraid? no, curious
                    </blockquote>
                    <figcaption className="about-quote-source">
                        — The Curious Case of Benjamin Button
                    </figcaption>
                </figure>
                <p className="about-intro">
                    my background is in software (ex-<a href="https://aisdr.com/" target="_blank" rel="noopener noreferrer">aisdr</a> [yc s23],{' '}
                    <a href="https://www.huawei.com/en/" target="_blank" rel="noopener noreferrer">huawei</a>,{' '}
                    <a href="https://www.opentext.com/about/brands/microfocus" target="_blank" rel="noopener noreferrer">micro focus</a>,{' '}
                    <a href="https://www.harmix.ai/" target="_blank" rel="noopener noreferrer">harmix</a>) and competitive programming (icpc ’22).{' '}
                    these days, i’m building products and figuring things out. i love reading, tennis, traveling, writing, and music!
                </p>
                <div className="about-links" aria-label="Social links">
                    <a href="https://twitter.com/intent/user?screen_name=dmytroomelian" target="_blank" rel="noreferrer">X</a>
                    <a href="https://www.linkedin.com/in/dmytro-omelian/" target="_blank" rel="noreferrer">LinkedIn</a>
                    <a href="https://domelian.substack.com/" target="_blank" rel="noreferrer">Substack</a>
                </div>
                <nav className="about-nav" aria-label="Homepage sections">
                    <a href="#projects">projects</a>
                    <a href="#experience">experience</a>
                    <Link to="/blog">writing</Link>
                    <Link to="/books">books</Link>
                    <a href="#now">now</a>
                </nav>
            </section>

            <main className="about-main-grid">
                <section className="about-section" id="projects">
                    <h2>projects</h2>
                    <div className="about-list">
                        {projects.map((project) => (
                            <ProjectItem
                                project={project}
                                key={project.name}
                            />
                        ))}
                    </div>
                </section>

                <section className="about-section" id="experience">
                    <h2>experience</h2>
                    <div className="about-list">
                        {work.map((job) => {
                            const content = (
                                <>
                                    <span className="about-list-line">
                                        <span className="about-list-title">{job.company}</span>
                                        <span className="about-list-dots" aria-hidden="true" />
                                        <span className="about-list-meta">{job.role}</span>
                                        <span className="about-list-year">{job.years}</span>
                                    </span>
                                    <span className="about-list-description">{job.description}</span>
                                </>
                            );

                            return job.url
                                ? <a className="about-list-item" href={job.url} target="_blank" rel="noreferrer" key={job.company}>{content}</a>
                                : <div className="about-list-item about-list-item-static" key={job.company}>{content}</div>;
                        })}
                    </div>
                    <Button as={Link} className="about-more-link" variant="text" to="/experience">full experience</Button>
                </section>

                <section className="about-section">
                    <h2>
                        writing
                        <span className="about-section-count">{writingPosts.length}</span>
                    </h2>
                    <div className="about-list about-writing-list">
                        {recentPosts.map((post) => (
                            <a className="about-list-item" href={post.externalUrl || post.substackUrl} target="_blank" rel="noreferrer" key={post.externalUrl || post.substackUrl}>
                                <span className="about-list-line">
                                    <span className="about-list-title">{post.title}</span>
                                    <span className="about-list-dots" aria-hidden="true" />
                                    <span className="about-list-year">{post.date.replace(/^[A-Za-z]+ \d{1,2}, /, '')}</span>
                                </span>
                                <span className="about-list-description">{post.preview}</span>
                            </a>
                        ))}
                    </div>
                    <Button as="a" className="about-more-link" variant="text" href="https://domelian.substack.com/" target="_blank" rel="noreferrer">all writing</Button>
                </section>

                <section className="about-section about-news-section" id="now">
                    <News />
                </section>
            </main>
            <LatestPostPopup />
        </div>
    );
}

export default About;
