> “At some point in your life, work on a startup, or at least a thing driven by a small group. Small group energy is amazing.”
>
> — Nabeel S. Qureshi, [“Principles”](https://nabeelqu.substack.com/p/principles)

On my first day at [AiSDR](https://aisdr.com), after a few hours of onboarding, I was reviewing a large pull request from a senior engineer. By the next day, I had shipped a change to production that roughly 50 customers could see.

That’s when I understood there was something different about startups.

I wasn’t looking for a job when I heard about AiSDR. [Bohdan](https://www.linkedin.com/in/bmykhaylivvv/), who became my colleague and friend, told me about the company in a university hallway and referred me later. I was curious enough to apply, mostly because of YC. [Y Combinator had always felt far away](/blog/my-first-time-in-stockholm-thanks); now I could sit down with two YC alumni who had just returned from San Francisco.

They had already exited their previous company and were starting another one in Lviv, Ukraine, this time with an ambitious target: build the leading AI sales platform.

At least it sounded fun.

I edited my CV on the train to Lviv. It was still outdated when I sent it, which bothered me because I thought my CV determined 99% of my chances of getting the job. I know now that it mostly gets you into the conversation. What happens there matters more.

Even then, I was only half-serious about joining. I took the interviews seriously and prepared for them, but my main reason for going was curiosity. I wanted to see how founders like these hired people.

Then I talked to them, and my attitude changed.

Maybe YC founders learn how to do this on purpose. They talk about the company, the problem, what they want to build, and suddenly you can imagine yourself inside it. I started thinking about how much I could learn there. The idea of joining stopped feeling hypothetical.

I still thought I had failed the technical interview, or at least half-failed it. When I code live, I make mistakes that I probably wouldn’t make alone. During the interview, we could search online and ask questions, which I initially assumed was a trap. After a while, asking for clarification felt less embarrassing than continuing to write bad code in silence.

Later, I found out that our CTO didn’t expect a clean solution without mistakes. He wanted to see what I did when I got stuck and whether I could think through a problem with someone else.

My conversation with our CEO felt almost too normal to count as an interview. He asked about my superpower and my startup experience. I had tried to build things on my own a few times, though those attempts felt closer to school projects than real startups. Back then, I couldn’t see how such questions helped him make a hiring decision. Now I understand: he was trying to learn about my values and whether we had the same vibe.

At the companies where I’d worked before, onboarding took weeks. Calls and introductory tasks piled up before anyone let you touch something important. AiSDR worked differently. You started with a real problem, asked questions when you got stuck, and learned by contributing.

That was exciting. It also meant the consequences were real.

![Black-and-white photo of an office with a framed "Make something people want" poster.](/images/posts/1000-days-at-yc-company/629be229.webp)

A few months later, we were building a backup for our main AI provider. If OpenAI went down, AiSDR would switch to Anthropic and keep running. At the time, though, Anthropic didn’t work reliably with the prompts we’d written for OpenAI, so we had to test the fallback carefully before customers used it.

I built the architecture and planned to enable it only for our team. Instead, I enabled it for every customer. Twice.

Once the first incident appeared to be over, I still needed to test the fallback. We hadn’t found the full cause yet, so I turned it back on and repeated the mistake. It’s embarrassing to write that now, but back then I was sure I was doing the right thing.

Part of the problem was that the button I clicked didn’t work the way I thought it did. The button I thought would enable it for us actually enabled it for everyone except us. I don’t know exactly what it cost us, but I know the incident contributed to some customers leaving.

I expected a difficult conversation with our CTO. Instead, we had a calm one. At some point, he asked:

> “Okay. What do you think we can change so this never happens again?”

Nobody needed an investigation to find out who had made the mistake. Instead, we spent the conversation working out why our system had allowed it and how to prevent it from happening again.

Together, we added a safeguard. Two and a half years later, it still sits in the system and does its job.

That incident changed what ownership meant to me. You hear the word often, especially in startup job descriptions, but after that, it meant more than “Who did it? I did.” It meant doing the right thing when nobody was watching. You don’t cut a corner because a task already says “done”; you try to make the result good. A change is done when it works for the customers who depend on it, not when you can say, “It’s no longer assigned to me,” or, “I don’t have a task for it in this sprint.” And when it breaks, you stay with the mess until you’ve fixed more than the immediate symptom.

On my first day, I saw how quickly a small team could trust someone. A few months later, I learned that being trusted also means owning what happens next.

There’s a piece of career advice I return to often: earn a lot or learn a lot, preferably both. In my twenties, I decided to put my learning curve first. A young startup may not match Google or Netflix on salary, but it puts real problems in front of you before you feel ready, then lets you solve them without waiting for permission.

Recently, I reached my 1,000th day at AiSDR. The number gave me a reason to look back. I’m glad Bohdan referred me. I’m glad Oleg and Yura gave me a chance to join.

After almost three years in a place with this much trust and responsibility, where people discuss problems so openly, it’s hard to imagine work happening any other way.
