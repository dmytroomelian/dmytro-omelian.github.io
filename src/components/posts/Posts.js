import React, { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getCommentCounts } from '../../api/siteData';
import PostComments, { DiscussionIcon, formatDiscussionLabel } from './PostComments';
import NewsletterSignup from '../forms/NewsletterSignup';
import { Button } from '../ui/Button';
import articles from '../../data/articles.json';
import { getPrerenderedArticle, loadArticleHtml } from './articleContent';
import './Posts.css';

// Written for this site only. Learned Anyway articles come from src/data/articles.json,
// which `npm run import:articles` generates.
const localPosts = [
    {
        id: 8,
        slug: "1984-book-note",
        title: "1984 — нотатка після прочитання",
        author: "Dima Omelian",
        date: "April 4, 2026",
        preview: "Мій перший роман-антиутопія і книга, яка змусила по-іншому дивитись на мову, правду і контроль.",
        unlisted: true,
        content: [
            "Мій перший роман-антиутопія і приємне знайомство з жанром.",
            "Чомусь на старті я думав, що книга буде про щось позитивне, бо в мене є англійське видання — воно рожеве, з хлопчиком на обкладинці (читав українську версію від КСД).",
            { type: "heading", text: "Далі можливі спойлери" },
            {
                type: "image",
                src: "/images/books/1984-cover-eng.jpeg",
                alt: "1984, англійське видання з рожевою обкладинкою",
                caption: "Моя англійська версія 1984 — та сама рожева обкладинка, яка спочатку здалась \"позитивною\".",
            },
            "Але після того, як почав читати і розуміти, про що вона, то побачив на цій рожевій обкладинці десятки деталей, яких раніше не помічав (руки, написи, щоденник, його стан, тощо).",
            "Все стало зрозуміло десь після 50 сторінок.",
            "Поведінка людей, партія, телеекрани, які за тобою слідкують, Гольдштайн… все дуже нагадує і легко проводити паралелі. В деякі моменти навіть не віриться, що люди можуть так себе поводити.",
            "Мені здається, це дуже гарна книга для десь 10–11 класу або університетського періоду. Мені дуже сподобалася.",
            "У мене є сформовані якісь бачення і переконання, які збігаються з тим, що відбувається в книзі, але багато нового.",
            "Джулія + Сміт Вінстон — цікаво, що ця книжка була навіть про любов. Я почав співпереживати Вінстону — мені було за нього сумно.",
            "В сцені про щурів було ще й дуже страшно… А момент зради О'Браяна — один з найбільш нищівних у книзі. Ти йому довіряєш разом з Вінстоном, і тебе ламають разом з ним.",
            "Маніпуляції правдою, тортури, НОВОМОВА, 2+2, назви міністерств і якесь дивне відчуття паралелізму з сучасним світом (ну і, звісно, з совком + нацистською Німеччиною).",
            { type: "heading", text: "Новомова як головний удар" },
            "Новомова — це, мабуть, ідея, яка запала мені найбільше. Мова не просто описує думки, вона їх формує і обмежує.",
            "Якщо в мові немає слова для \"свобода\" — чи можеш ти взагалі про неї думати?",
            "Ще з цією AI-епохою згадуєш, що мова = контроль, і в 1984, і зараз.",
            { type: "heading", text: "Чотири спайки продажів за останні 20 років" },
            {
                type: "image",
                src: "/images/books/1984-sales-spikes.png",
                alt: "Графік спайків продажів 1984",
                caption: "Сплески продажів 1984 та причини, які з ними співпали.",
            },
            {
                type: "list",
                items: [
                    "2013 — повʼязаний зі Сноуденом і витоком даних про масове стеження NSA. Продажі на Amazon зросли на 6000%+ за 24 години.",
                    "2017 — коли Трампа обрали і Келліенн Конвей сказала \"alternative facts\" на захист брехні про розмір натовпу на інавгурації. Продажі зросли на 9500%, Penguin надрукував 500 000 копій за тиждень (ДВОМИСЛ + маніпуляція правдою).",
                    "2021 — штурм Капітолію 6 січня + книга увійшла в public domain у більшості країн світу (крім США, де копірайт діє до 2045). Зʼявились десятки нових видань від різних видавництв.",
                    "2025 — чергова інавгурація Трампа.",
                ],
            },
            { type: "heading", text: "Кілька фактів про книгу" },
            {
                type: "list",
                items: [
                    "Є теорія що назва роману утворена від \"перевернутого\" року написання (1948), але це не точно — в чернетках Орвел спочатку писав 1980, потім 1982, і лише потім 1984.",
                    "Це 9-та і остання книга Орвела, написана за життя.",
                    "Надихнувся романом-антиутопією Євгена Замятіна \"Ми\" (1924) — Орвел прочитав його приблизно в 1946 році і навіть написав рецензію.",
                    "В 1984 році книга очолювала список бестселерів США.",
                    "Загалом продано понад 30 мільйонів копій по всьому світу.",
                ],
            },
        ],
        englishContent: [
            "My first dystopian novel and a pleasant introduction to the genre.",
            "For some reason at the start I thought the book would be positive because I own a pink English edition with a boy on the cover (I read the Ukrainian edition from KSD).",
            { type: "heading", text: "Spoilers ahead" },
            {
                type: "image",
                src: "/images/books/1984-cover-eng.jpeg",
                alt: "1984, English edition with a pink cover",
                caption: "My English copy of 1984 — the pink cover that initially felt strangely optimistic.",
            },
            "But once I started reading and understanding what it is about, I noticed dozens of details on that pink cover that I had missed before (hands, inscriptions, the diary, its condition, etc.).",
            "Everything clicked for me after about 50 pages.",
            "People’s behavior, the Party, the telescreens watching you, Goldstein… it all feels painfully familiar and easy to draw parallels with. At times you can’t believe people could behave like this.",
            "I think it is a great book for 10–11 grade or the university period. I loved it.",
            "I already had some formed views and beliefs that align with what happens in the book, but there was a lot that felt new.",
            "Julia + Winston Smith — it’s interesting that the book is also about love. I started empathizing with Winston — I felt sad for him.",
            "The rat scene was terrifying… And O’Brien’s betrayal is one of the most devastating moments in the book. You trust him together with Winston, and you get broken together with him.",
            "Truth manipulation, torture, NEWSPEAK, 2+2, the ministry names, and that strange sense of parallelism with the modern world (and of course with the USSR + Nazi Germany).",
            { type: "heading", text: "Newspeak as the biggest punch" },
            "Newspeak is probably the idea that stuck with me the most. Language doesn’t just describe thoughts — it shapes and limits them.",
            "If a language doesn’t have a word for “freedom,” can you even think about it?",
            "And with this AI era, you remember again that language = control, both in 1984 and now.",
            { type: "heading", text: "Four sales spikes in the last 20 years" },
            {
                type: "image",
                src: "/images/books/1984-sales-spikes.png",
                alt: "Chart of 1984 sales spikes",
                caption: "Sales spikes for 1984 and the events that coincided with them.",
            },
            {
                type: "list",
                items: [
                    "2013 — linked to Snowden and the NSA mass-surveillance leak. Amazon sales jumped 6000%+ in 24 hours.",
                    "2017 — after Trump’s election and Kellyanne Conway’s “alternative facts” comment. Sales rose 9500%, Penguin reprinted 500,000 copies in a week (DOUBLETHINK + truth manipulation).",
                    "2021 — Jan 6 Capitol attack + the book entered the public domain in most countries (except the US, where copyright lasts until 2045). Dozens of new editions appeared.",
                    "2025 — another Trump inauguration.",
                ],
            },
            { type: "heading", text: "A few facts about the book" },
            {
                type: "list",
                items: [
                    "There’s a theory that the title comes from the “reversed” year of writing (1948), but it’s not certain — in drafts Orwell first wrote 1980, then 1982, and only later 1984.",
                    "It was Orwell’s 9th and last book published in his lifetime.",
                    "He was inspired by Yevgeny Zamyatin’s dystopian novel We (1924) — Orwell read it around 1946 and even wrote a review.",
                    "In 1984 the book topped the US bestseller list.",
                    "Over 30 million copies sold worldwide.",
                ],
            },
        ],
    },
    {
        id: 7,
        slug: "im-23-today",
        title: "I'm 23 today",
        date: "March 25, 2026",
        preview: "so: 23 random facts about me that i probably never mentioned.",
        content: [
            "i'm 23 today.",
            "so: 23 random facts about me that i probably never mentioned.",
            "1. i have a ukulele that i play once a year. one day i will start my ukulele career.",
            "2. i played ping pong professionally at school for 1.5 years and once got 3rd place at a city tournament.",
            "3. i keep saying that i drink coffee. actually, i started only after moving to Lviv (damn, this community...), and my coffee is basically відро of milk with a little bit of coffee.",
            "4. when i was a child, i had loooots of LEGO.",
            "5. i have a bicycle but still haven't bought a mudguard or a bell for it. bad.",
            "6. i take English lessons and, honestly, my speaking still frustrates me sometimes.",
            "7. i am an active contributor to the dead internet theory, which probably also explains why i don't have TikTok, Instagram, Telegram, Viber, etc.",
            "8. i want to buy drums one day.",
            "9. my favorite fruit is an orange.",
            "10. i am in love with the idea of Meta glasses. and not because i wear glasses, you know.",
            "11. i want to become a bookworm this year. i even downloaded more books than i can realistically read, but the intention is there.",
            "12. my first internship was at a crypto company, and right after that i was dangerously close to joining an internship at a gambling company. i was bad at researching companies.",
            "13. i have 1.5k Apple Notes and 5.5k completed reminders.",
            "14. i still don't have a driver's license.",
            "15. i used to solve LeetCode problems for fun. like actual fun.",
            "16. there are only two people who call me Митько: my grandmother and Andrii -_-",
            "17. i was born on a Tuesday.",
            "18. i tried betting on sports events once. lost 150 UAH and quit.",
            "19. i didn't have a single date during university.",
            "20. i love reading people and watching behavior. sometimes i can stare at strangers 👀",
            "21. a school teacher got me into programming 8 years ago. right after that, i joined a programming school, and that's where i met Po for the first time 🥰",
            "22. once i was fired.",
            "23. i moved to a new country recently.",
            "hope that by next year i'll either have +1 here or 24 completely new ones.",
            "✌️"
        ],
    },
    {
        id: 6,
        slug: "how-donald-knuths-ai-experiment-changed-my-approach-to-testing-ideas",
        title: "How Donald Knuth's AI Experiment Changed My Approach to Testing Ideas",
        author: "Dima Omelian",
        date: "March 21, 2026",
        preview: "Donald Knuth just changed how I think about validating ideas.",
        content: [
            "Donald Knuth just changed how I think about validating ideas.",
            "Here's the backstory: Knuth, the godfather of computer science, had been stuck on an open graph theory conjecture for weeks.",
            "His colleague Filip Stappers fed the exact problem to Claude (Anthropic). In roughly 1 hour and 31 systematic explorations, Claude tried brute-force searches, invented what he called serpentine patterns, hit dead ends, pivoted strategies, and eventually found a working solution for all cases [1].",
            "Knuth's reaction? \"It seems that I'll have to revise my opinions about 'generative AI' one of these days.\"",
            "This paper is so impressive, even if I definitely did not understand all of it.",
            "But the key point I understood and immediately asked myself was simple: why am I still validating my ideas manually?",
            "So I started doing exactly that with Claude Cowork. Thanks to Yuriy Zaremba for giving the whole team access.",
            { type: "heading", text: "The process" },
            "The last experiment was on Friday: validating a hypothesis about bad emails at AiSDR.",
            "The process is surprisingly simple:",
            "-> I described the hypothesis I wanted to validate. I had already done some Datadog work to come up with it.",
            "-> I gave Claude the API key for one of our providers and the context it needed.",
            "-> I provided limitations and restrictions.",
            "-> Claude wrote the code, built the filtration algorithm, ran the experiments, and logged everything [2].",
            "-> It calculated metrics, tested edge cases, and iterated on the approach.",
            "-> I got back structured results with all the reasoning visible.",
            "It's like having a research partner who doesn't sleep, doesn't get bored, and documents every single step.",
            "What impressed me most was the process itself. It looked exactly like what Knuth described in his paper. Claude did not just try one thing. It explored systematically. It tried an approach, evaluated it, hit a wall, changed direction, and kept going.",
            "That's not generating text. That's experimenting.",
            "The difference between reading about AI capabilities and actually watching it validate your hypothesis in real time, writing code, running calculations, and logging results, is huge. It also saves an absurd amount of time.",
            "Back when I was doing research at the Center for Responsible AI at NYU on incorporating stability objectives into the design of data-intensive pipelines, I ran lots of experiments on my own. Now I can see that with tools like this, I would mostly create hypotheses, analyze them, and top up my Claude account balance from time to time :) [3]",
            "If you have an idea you've been sitting on because testing it properly feels like too much work, just describe it. Let Claude do the experimenting.",
            "You might be surprised what comes back.",
            { type: "heading", text: "References" },
            {
                type: "link",
                prefix: "[1] Paper: ",
                text: "claude-cycles.pdf",
                url: "https://www-cs-faculty.stanford.edu/~knuth/papers/claude-cycles.pdf"
            },
            "[2] Logging is important since I can validate every step on a small sample first, then scale up.",
            "[3] This research was online, and thanks to Ukrainian Catholic University and UCU Faculty of Applied Sciences / APPS UCU."
        ]
    },
    {
        id: 3,
        slug: "about-nvidia-way",
        title: "About Nvidia Way",
        date: "January 13, 2026",
        preview: "The Nvidia Way felt less like a success story and more like a field guide to pressure, clarity, and obsession with detail.",
        content: [
            "People joke that \"NVIDIA works 25/8.\" After reading The Nvidia Way, that line stops being a meme and becomes a culture description. This is a company where urgency is essential and \"hard-working\" defines the core approach. And the book makes one thing painfully clear: this culture is powerful and definitely not for everyone.",
            "What I liked about the book is that it does not try to be just a success story. It reads more like a field guide to a specific kind of excellence: the kind that comes from pressure, clarity, and obsession with details. Tae Kim's framing is basically: yes, NVIDIA is a tech giant now, but it was also a company that almost died more than once, and all of that shaped how it works today.",
            "My biggest takeaway: NVIDIA's hardcore reputation is not just about hours, it is about how they think. The book consistently led me into one thing that I am now thinking about how to implement in my life: understand things in detail. The kind of detailed understanding where, if someone asks why three times, you are still standing. This is also why I suddenly started thinking maybe I do need a whiteboard in my life.",
            "Whiteboard at NVIDIA is a weapon. Jensen (and the whole company) uses it to force real-time reasoning: if you cannot explain it live, you do not understand it yet. Whiteboard makes your thinking public and therefore improvable.",
            "Another practice I loved (and think about stealing) is the top-5-things email habit: people send Jensen their top priorities and thoughts, and he uses it as a sensory system for the whole company. The line that stuck with me is that he wants to detect the weak signals, not the obvious trends everyone sees, but the early whispers at the edges. Imagine the newsletter format from the whole company with greatest insights. Sounds cool to me.",
            "This system is demanding because it starts at the CEO. Jensen's style is intense, direct, detail-heavy, and built for speed. NVIDIA is described as a hardcore culture with high accountability, and Jensen stays extremely close to decisions, reportedly with a very large number of direct reports.",
            "At the same time, the story is not simply work more. There is a weird contradiction I respect: high expectations plus a kind of humanity. NVIDIA's own reporting shows overall turnover around 5.3% (FY23) versus a semiconductor industry average of 19.2%, which is not what you would expect from a place with a hardcore reputation. So something is working: mission, compensation, talent density, and the feeling that you are building the future (not just shipping tickets).",
            "The personal-life tradeoff is where I have mixed feelings. Reading about Jensen's always-on mode did not shock me; it made me recognize a pattern. The book mostly avoids personal life commentary, but when small paragraphs appear, like answering emails during moments other people would treat as off-limits, it paints a clear picture: the intensity is not seasonal, it is identity-level. Always.",
            "And then there is the thought that kept returning, and it is the one I cannot unsee: there is no second Jensen inside NVIDIA. The book raises the uncomfortable question of what happens to a culture that is so tightly coupled to one person. Maybe they have plan B or C. Maybe the system can evolve. But it is still fascinating (and a little scary) to see a company run like an extension of one founder's mind.",
            "So my conclusion is simple: The Nvidia Way is inspiring, but not in a copy-paste this culture way. It is more like: here is what it looks like when a company decides to be exceptional on purpose, every day, for decades. Take what you like: the whiteboard thinking, the weak-signal detection, the obsession with details, the bias for action. And if you are curious whether you would thrive in a 25/8 environment, this book is basically an invitation to find out."
        ]
    },
    {
        id: 4,
        slug: "do-it-monthly-well-or-just-from-time-to-time",
        title: "do it monthly! (well, or just from time to time)",
        date: "February 4, 2026",
        preview: "Start of the month feels like the best time to review and reflect, and monthly updates turned from an experiment into a habit.",
        unlisted: true,
        content: [
            "start of the month feels like the best time to review and reflect (as we know).",
            "for the last 13 months, i've been writing something called \"monthly updates.\"",
            "it started as a \"let's give it a try\" and built up into habit.",
            "historically, i think it came from work.",
            "at aisdr we have monthly updates (the ones we send to our investors).",
            "they are not the \"look how busy we are\" kind.",
            "more like what happened, what changed, what we learned, what we do next.",
            "pretty simple ones but well-written.",
            "(frankly speaking, waiting for them at the end of each month is like anticipating a new journal edition 😅)",
            "i used to love yearly planning (even if i only executed half of it).",
            "but seeing this monthly loop was a totally new thing for me.",
            "it forces you to move and iterate faster.",
            "since i started doing monthly updates myself, i'm not a big fan of yearly planning anymore.",
            "i still do a yearly review, just to look back at what actually happened.",
            "but planning a whole year ahead feels too imaginary.",
            "monthly is real enough.",
            "my routine is simple.",
            "i sit down at the end of the month and i review a few sources of truth:",
            "my notes\nmy calendar\nsome analytics (work, product, writing, whatever matters this month).",
            "i'm trying to rebuild the month from scratch.",
            "then i try to answer a few questions:",
            "what was good\nwhat was bad\nwhat should change next month\nwhat i said no to (and maybe should revisit), etc.",
            "the output is usually one short document.",
            "sometimes messy.",
            "sometimes surprisingly clear.",
            "what i still lack is some kind of urgency. or maybe ambition.",
            "sometimes people can look at my monthly goals and say:",
            "(okey, maybe not people, but that's what i could say to me)",
            "\"why can't you do this in a week\"",
            "and honestly i don't always have a good explanation.",
            "anything i say starts to sound like excuses.",
            "maybe it is just being realistic about capacity, or maybe i'm moving too slow.",
            "i'm still figuring it out.",
            "but i'd rather have a realistic loop that runs every month than a bold plan i forget in a week.",
            "after i write the update, i send it to a few people.",
            "i have 7 people in my list. my (so-called) accountability partners (or whatever they call it, just some nice people).",
            "they don't need to reply. they don't even need to read. they can just archive it.",
            "that's actually how i start most of my updates: \"thanks for reading or archiving.\"",
            "the purpose is not \"if people read.\" the purpose is for me to press send.",
            "it turns reflection into something more concrete, like a small commitment.",
            "i think this habit can be applied anytime.",
            "you don't need substack. you don't need linkedin. you don't need a big template.",
            "it can be as simple as emailing yourself 5 bullet points:",
            "one thing i'm proud of\none thing i regret\none thing i learned\none thing i should stop\none focus for next month.",
            "the point is to make it consistent. just try it. you can simply start writing only to yourself.",
            "additionally, i have a gpt project and the knowledge base is essays, memos, and my monthly update. i call it coach and talk to it from time to time :)."
        ]
    },
];

const DEFAULT_AUTHOR = 'Dima Omelian';

export const posts = [...articles, ...localPosts];

export const formatPostMonthYear = (date) =>
    date.replace(/^([A-Za-z]{3})[A-Za-z]* \d{1,2}, (\d{4})$/, '$1 $2');

const getPostIdentity = (post) => post.externalUrl || post.slug;

export function getPostAnchorId(post) {
    const source = (typeof post?.slug === 'string' && post.slug.trim())
        || String(post?.externalUrl || post?.id || post?.title || 'post');
    const normalized = source
        .toLowerCase()
        .replace(/^https?:\/\//, '')
        .replace(/[^a-z0-9_-]+/g, '-')
        .replace(/^-+|-+$/g, '');

    return `post-${normalized || 'item'}`;
}

export function getPublishedPosts(sourcePosts = posts) {
    const seen = new Set();

    return sourcePosts
        .filter((post) => post && !post.unlisted)
        .slice()
        .sort((a, b) => new Date(b.date) - new Date(a.date))
        .filter((post) => {
            const key = getPostIdentity(post);
            if (seen.has(key)) {
                return false;
            }
            seen.add(key);
            return true;
        });
}

export const publishedPosts = getPublishedPosts();

function getPostYear(post) {
    const year = new Date(post.date).getFullYear();
    if (!Number.isNaN(year)) {
        return String(year);
    }

    const match = String(post.date || '').match(/\b(\d{4})\b/);
    return match ? match[1] : 'Undated';
}

export function groupPostsByYear(postList) {
    return postList.reduce((groups, post) => {
        const year = getPostYear(post);
        const lastGroup = groups[groups.length - 1];

        if (lastGroup && lastGroup.year === year) {
            lastGroup.posts.push(post);
        } else {
            groups.push({ year, posts: [post] });
        }

        return groups;
    }, []);
}

function useNarrowViewport(query) {
    const getMatches = () => (
        typeof window !== 'undefined'
        && typeof window.matchMedia === 'function'
        && window.matchMedia(query).matches
    );
    const [matches, setMatches] = useState(getMatches);

    useEffect(() => {
        if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
            return undefined;
        }

        const mediaQuery = window.matchMedia(query);
        const update = () => setMatches(mediaQuery.matches);
        update();

        if (typeof mediaQuery.addEventListener === 'function') {
            mediaQuery.addEventListener('change', update);
            return () => mediaQuery.removeEventListener('change', update);
        }

        if (typeof mediaQuery.addListener === 'function') {
            mediaQuery.addListener(update);
            return () => mediaQuery.removeListener(update);
        }

        return undefined;
    }, [query]);

    return matches;
}

function getPostAuthor(post) {
    return post.author || DEFAULT_AUTHOR;
}

function PostMeta({ date, commentCount, discussionHref, selected = false }) {
    return (
        <div className={`post-meta${selected ? ' post-meta-selected' : ''}`}>
            <span className="post-meta-date">{date}</span>
            {typeof commentCount === 'number' && (
                <>
                    <span className="post-meta-separator" aria-hidden="true">•</span>
                    {discussionHref ? (
                        <a className="post-discussion-link" href={discussionHref}>
                            <DiscussionIcon className="post-discussion-icon" />
                            <span>{formatDiscussionLabel(commentCount)}</span>
                        </a>
                    ) : (
                        <span className="post-discussion-link post-discussion-link-static">
                            <DiscussionIcon className="post-discussion-icon" />
                            <span>{formatDiscussionLabel(commentCount)}</span>
                        </span>
                    )}
                </>
            )}
        </div>
    );
}

function PostListItem({ post, anchorId, commentCountsBySlug }) {
    const itemId = anchorId || getPostAnchorId(post);
    const isExternalPost = Boolean(post.externalUrl);
    const className = `post-item${post.image ? ' post-item-with-image' : ''}${isExternalPost ? ' post-item-external' : ''}`;
    const content = (
        <>
            {post.image && (
                <div className="post-preview-image-wrap">
                    <img className="post-preview-image" src={post.image.src} alt={post.image.alt || ''} loading="lazy" />
                </div>
            )}
            <div className="post-item-content">
                <h3>{post.title}</h3>
                {isExternalPost ? (
                    <>
                        <div className="post-meta">
                            <span className="post-meta-date">{formatPostMonthYear(post.date)}</span>
                        </div>
                        <p className="post-preview">{post.preview}</p>
                    </>
                ) : (
                    <>
                        <PostMeta
                            date={formatPostMonthYear(post.date)}
                            commentCount={commentCountsBySlug[post.slug]}
                        />
                        <p className="post-preview">{post.preview}</p>
                    </>
                )}
            </div>
        </>
    );

    if (isExternalPost) {
        return (
            <a
                key={post.id}
                id={itemId}
                href={post.externalUrl}
                className={className}
                target="_blank"
                rel="noopener noreferrer"
            >
                {content}
            </a>
        );
    }

    return (
        <Link key={post.id} id={itemId} to={`/blog/${post.slug}`} className={className}>
            {content}
        </Link>
    );
}

function renderBacklink(link, index) {
    if (!link?.href || !link?.label) {
        return null;
    }

    const isInternal = link.href.startsWith('/');

    if (isInternal) {
        return (
            <Link key={`${link.href}-${index}`} to={link.href} className="post-backlink">
                {link.label}
            </Link>
        );
    }

    return (
        <a
            key={`${link.href}-${index}`}
            href={link.href}
            className="post-backlink"
            target="_blank"
            rel="noopener noreferrer"
        >
            {link.label}
        </a>
    );
}

function renderContentBlock(block, index) {
    if (typeof block === 'string') {
        return <p key={index}>{block}</p>;
    }

    if (block?.type === 'image') {
        return (
            <figure key={index} className="post-figure">
                <img className="post-image" src={block.src} alt={block.alt || ''} loading="lazy" />
                {block.caption ? <figcaption className="post-figcaption">{block.caption}</figcaption> : null}
            </figure>
        );
    }

    if (block?.type === 'heading') {
        return (
            <h3 key={index} className="post-section-heading">
                {block.text}
            </h3>
        );
    }

    if (block?.type === 'caption') {
        return (
            <p key={index} className="post-caption">
                {block.text}
            </p>
        );
    }

    if (block?.type === 'link') {
        return (
            <p key={index}>
                {block.prefix}
                <a href={block.url} target="_blank" rel="noopener noreferrer">
                    {block.text}
                </a>
                {block.suffix}
            </p>
        );
    }

    if (block?.type === 'list' && Array.isArray(block.items)) {
        const ListTag = block.ordered ? 'ol' : 'ul';

        return (
            <ListTag key={index} className="post-list">
                {block.items.map((item, itemIndex) => (
                    <li key={`${index}-${itemIndex}`}>{item}</li>
                ))}
            </ListTag>
        );
    }

    return null;
}

function ArticleBody({ slug }) {
    const [html, setHtml] = useState(() => getPrerenderedArticle(slug));
    const [hasError, setHasError] = useState(false);

    useEffect(() => {
        if (html !== null) {
            return undefined;
        }

        let isActive = true;

        loadArticleHtml(slug)
            .then((nextHtml) => {
                if (isActive) {
                    setHtml(nextHtml);
                }
            })
            .catch(() => {
                if (isActive) {
                    setHasError(true);
                }
            });

        return () => {
            isActive = false;
        };
    }, [html, slug]);

    if (hasError) {
        return <p>Could not load the article. Please refresh the page or read it on Learned Anyway.</p>;
    }

    if (html === null) {
        return <p>Loading...</p>;
    }

    // The HTML comes from this repository's own markdown files.
    return <div dangerouslySetInnerHTML={{ __html: html }} />;
}

function Posts() {
    const writingRef = useRef(null);
    const [commentCountsBySlug, setCommentCountsBySlug] = useState({});
    const isNarrowIndex = useNarrowViewport('(max-width: 900px)');
    const [isNarrowIndexOpen, setIsNarrowIndexOpen] = useState(false);
    const yearGroups = groupPostsByYear(publishedPosts);
    const latestYear = yearGroups[0]?.year;
    const [openYears, setOpenYears] = useState(() => new Set(latestYear ? [latestYear] : []));

    useEffect(() => {
        let isActive = true;
        const localPostSlugs = publishedPosts
            .filter((post) => !post.externalUrl && !post.substackUrl)
            .map((post) => post.slug);

        getCommentCounts(localPostSlugs)
            .then(nextCounts => {
                if (isActive) {
                    setCommentCountsBySlug(nextCounts);
                }
            })
            .catch(() => {
                // Keep the blog index usable if the comments endpoint is unavailable.
            });

        return () => {
            isActive = false;
        };
    }, []);

    const handleIndexLinkClick = (event, anchorId) => {
        const target = document.getElementById(anchorId);
        if (!target) {
            return;
        }

        event.preventDefault();
        if (typeof target.scrollIntoView === 'function') {
            target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    };

    const handleYearToggle = (year, isOpen) => {
        setOpenYears((current) => {
            if (current.has(year) === isOpen) {
                return current;
            }

            const next = new Set(current);
            if (isOpen) {
                next.add(year);
            } else {
                next.delete(year);
            }
            return next;
        });
    };

    return (
        <div className='posts-container blog-index-page'>
            <div className="writing-header">
                <h1>Blog</h1>
                <NewsletterSignup contentRef={writingRef} />
            </div>

            <div className="blog-layout">
                <details
                    className="blog-index-disclosure"
                    open={!isNarrowIndex || isNarrowIndexOpen}
                    onToggle={(event) => {
                        if (isNarrowIndex) {
                            setIsNarrowIndexOpen(event.currentTarget.open);
                        }
                    }}
                >
                    <summary className="blog-index-summary">Index</summary>
                    <nav className="blog-index" aria-label="Blog index">
                        {yearGroups.map(({ year, posts: yearPosts }) => (
                            <details
                                key={year}
                                className="blog-index-year"
                                open={openYears.has(year)}
                                onToggle={(event) => handleYearToggle(year, event.currentTarget.open)}
                            >
                                <summary className="blog-index-year-summary">
                                    <span>{year}</span>
                                </summary>
                                <ul className="blog-index-list">
                                    {yearPosts.map((post) => {
                                        const anchorId = getPostAnchorId(post);
                                        return (
                                            <li key={getPostIdentity(post)}>
                                                <a
                                                    className="blog-index-link"
                                                    href={`#${anchorId}`}
                                                    onClick={(event) => handleIndexLinkClick(event, anchorId)}
                                                >
                                                    {post.title}
                                                </a>
                                            </li>
                                        );
                                    })}
                                </ul>
                            </details>
                        ))}
                    </nav>
                </details>

                <div className="items-list" ref={writingRef}>
                    {publishedPosts.map((post) => {
                        const anchorId = getPostAnchorId(post);
                        return (
                            <PostListItem
                                key={getPostIdentity(post)}
                                post={post}
                                anchorId={anchorId}
                                commentCountsBySlug={commentCountsBySlug}
                            />
                        );
                    })}
                </div>
            </div>
        </div>
    );
}

export function PostDetail() {
    const writingRef = useRef(null);
    const { slug } = useParams();
    const item = posts.find(entry => entry.slug === slug);
    const [commentCount, setCommentCount] = useState();
    const [showEnglish, setShowEnglish] = useState(false);
    const hasEnglish = Boolean(item?.englishContent?.length);
    const contentToRender = item?.content
        ? (showEnglish && hasEnglish ? item.englishContent : item.content)
        : [];
    const backlinks = Array.isArray(item?.backlinks)
        ? item.backlinks.filter((link) => link?.href && link?.label)
        : [];

    useEffect(() => {
        setShowEnglish(false);
    }, [slug]);

    useEffect(() => {
        if (!item) {
            return undefined;
        }

        const previousTitle = document.title;
        document.title = item.seoTitle || item.title;

        return () => {
            document.title = previousTitle;
        };
    }, [item]);

    useEffect(() => {
        if (item?.externalUrl) {
            window.location.replace(item.externalUrl);
        }
    }, [item]);

    if (!item) {
        return (
            <div className='posts-container'>
                <Button as={Link} to="/blog" className="go-back" variant="text">Go back to blog</Button>
                <p>Post not found.</p>
            </div>
        );
    }

    if (item.externalUrl) {
        return (
            <div className='posts-container'>
                <Button as={Link} to="/blog" className="go-back" variant="text">Go back to blog</Button>
                <p>Redirecting to article...</p>
                <a
                    className="post-external-cta"
                    href={item.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                >
                    Open post
                </a>
            </div>
        );
    }

    return (
        <div className='posts-container'>
            <div className="selected-item">
                <Button as={Link} to="/blog" className="go-back" variant="text">Go back to blog</Button>
                <h1>{item.title}</h1>
                <p className="post-author">{getPostAuthor(item)}</p>
                <PostMeta
                    date={item.date}
                    commentCount={commentCount}
                    discussionHref="#discussion"
                    selected
                />
                {item.substackUrl && (
                    <p className="post-source">
                        Originally published on{' '}
                        <a href={item.substackUrl} target="_blank" rel="noopener noreferrer">Substack</a>.
                    </p>
                )}
                {backlinks.length > 0 && (
                    <div className="post-backlinks">
                        {backlinks.map(renderBacklink)}
                    </div>
                )}
                {hasEnglish && (
                    <button
                        type="button"
                        className="post-language-toggle"
                        onClick={() => setShowEnglish((current) => !current)}
                    >
                        {showEnglish ? 'Show in Ukrainian' : 'Show in English'}
                    </button>
                )}
                <div className="post-subscribe">
                    <NewsletterSignup key={slug} contentRef={writingRef} />
                </div>
                <div className="post-body" ref={writingRef}>
                    {item.content
                        ? contentToRender.map(renderContentBlock)
                        : <ArticleBody key={slug} slug={slug} />}
                </div>
                <PostComments
                    postSlug={item.slug}
                    postTitle={item.title}
                    onCountChange={setCommentCount}
                />
            </div>
        </div>
    );
}

export default Posts;
