import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { checkRateLimit, getClientIp } from '@/lib/security';
import { createLogger } from '@/lib/utils/logger';
import { isValidCsrf } from '@/lib/security/csrf';

const logger = createLogger('contact');

const ContactSchema = z.object({
    name: z.string().min(1, 'Name is required').max(100),
    email: z.string().email('Invalid email address'),
    subject: z.string().min(1, 'Subject is required'),
    message: z.string().min(10, 'Message must be at least 10 characters').max(5000),
});

export async function POST(request: NextRequest) {
    if (!isValidCsrf(request)) {
        return NextResponse.json({ error: 'Invalid CSRF token' }, { status: 403 });
    }

    try {
        // Rate limiting
        const ip = await getClientIp();
        const { allowed, resetAt } = await checkRateLimit(`contact:${ip}`, 'anonymous');

        if (!allowed) {
            return NextResponse.json(
                { error: 'Too many requests. Please try again later.' },
                { status: 429, headers: { 'Retry-After': Math.ceil((resetAt.getTime() - Date.now()) / 1000).toString() } }
            );
        }

        const body = await request.json();
        const result = ContactSchema.safeParse(body);

        if (!result.success) {
            return NextResponse.json(
                { error: 'Invalid form data', details: result.error.issues },
                { status: 400 }
            );
        }

        const { name, email, subject, message } = result.data;

        // Log the contact message (in production, you'd send an email or save to DB)
        logger.info('Contact form submission', {
            timestamp: new Date().toISOString(),
            name,
            email,
            subject,
            message: message.substring(0, 100) + (message.length > 100 ? '...' : ''),
        });

        // Here you could:
        // 1. Send an email using a service like Resend, SendGrid, or Nodemailer
        // 2. Save to database for admin review
        // 3. Send to a Slack/Discord webhook
        // 4. Create a support ticket in your system

        // Example with Resend (uncomment and configure if you have Resend set up):
        /*
        const { Resend } = require('resend');
        const resend = new Resend(process.env.RESEND_API_KEY);
        
        await resend.emails.send({
            from: 'MangaLab <noreply@mangalab.ai>',
            to: ['support@mangalab.ai'],
            replyTo: email,
            subject: `[Contact] ${subject} - from ${name}`,
            html: `
                <h2>New Contact Form Submission</h2>
                <p><strong>From:</strong> ${name} (${email})</p>
                <p><strong>Subject:</strong> ${subject}</p>
                <hr />
                <p>${message.replace(/\n/g, '<br />')}</p>
            `,
        });
        */

        return NextResponse.json({
            success: true,
            message: 'Your message has been sent successfully!',
        });
    } catch (error) {
        logger.error('Contact form error', error);
        return NextResponse.json(
            { error: 'Failed to send message. Please try again later.' },
            { status: 500 }
        );
    }
}
