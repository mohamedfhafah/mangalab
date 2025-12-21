/**
 * Disposable Email Domain Blocker
 * 
 * This list contains common disposable/temporary email domains that are
 * often used to create fake accounts and abuse free credit systems.
 */

// Top 200+ disposable email domains
const DISPOSABLE_EMAIL_DOMAINS = new Set([
    // Common temp mail services
    'tempmail.com', 'temp-mail.org', 'tempmail.net', 'temp-mail.io',
    'guerrillamail.com', 'guerrillamail.org', 'guerrillamail.net', 'guerrillamail.biz',
    'sharklasers.com', 'guerrillamailblock.com', 'pokemail.net', 'spam4.me',
    '10minutemail.com', '10minutemail.net', '10minutemail.org', '10minutemail.co.za',
    'mailinator.com', 'mailinator.net', 'mailinator.org', 'mailinator2.com',
    'throwaway.email', 'throwawaymail.com', 'throam.com', 'trash-mail.com',
    'trashmail.com', 'trashmail.net', 'trashmail.org', 'trashmail.ws',
    'yopmail.com', 'yopmail.fr', 'yopmail.net', 'cool.fr.nf', 'jetable.fr.nf',
    'maildrop.cc', 'mailnesia.com', 'mailcatch.com', 'mailsac.com',
    'fakeinbox.com', 'fakemailgenerator.com', 'emailfake.com',
    'getnada.com', 'nada.email', 'tempail.com', 'tempr.email',
    'dispostable.com', 'mintemail.com', 'mohmal.com', 'emailondeck.com',

    // More temp email services
    'mailnull.com', 'spamgourmet.com', 'spamex.com', 'dodgeit.com',
    'mytrashmail.com', 'spam.la', 'mailforspam.com', 'tempmailaddress.com',
    'getairmail.com', 'discard.email', 'discardmail.com', 'spamfree24.org',
    'mailtemp.net', 'imails.info', 'hmamail.com', 'mt2009.com',
    'mt2014.com', 'mt2015.com', 'thankyou2010.com', 'trash2009.com',
    'bumpymail.com', 'classicmail.co.za', 'tempinbox.com', 'tempomail.fr',
    'tmpmail.org', 'tmpmail.net', 'wegwerfmail.de', 'wegwerfmail.net',
    'wegwerfmail.org', 'mailexpire.com', 'mailmoat.com', 'spambox.us',

    // Guerrilla mail variants
    'grr.la', 'guerrillamail.de', 'guerrillamail.info', 'guerrillamailblock.com',

    // Mailinator variants
    'sogetthis.com', 'mailinater.com', 'veryrealemail.com', 'reconmail.com',

    // Other popular ones
    'burnermail.io', 'burpcollaborator.net', 'byom.de', 'cmail.net',
    'cock.li', 'crapmail.org', 'crazy.com', 'dacoolest.com',
    'deadaddress.com', 'despammed.com', 'devnullmail.com', 'dfgh.net',
    'digitalsanctuary.com', 'directbox.com', 'discard.email', 'discardmail.de',
    'disposable.com', 'disposableaddress.com', 'disposableemailaddresses.com',
    'disposableinbox.com', 'dispose.it', 'dispostable.com', 'dm.w3internet.co.uk',
    'dodgegraphics.com', 'dodgit.com', 'donemail.ru', 'dontreg.com',
    'dontsendmespam.de', 'drdrb.com', 'dump-email.info', 'dumpmail.de',
    'dumpyemail.com', 'e-mail.com', 'e-mail.org', 'e4ward.com',
    'easytrashmail.com', 'einmalmail.de', 'email60.com', 'emaildrop.io',
    'emailias.com', 'emaillime.com', 'emailsensei.com', 'emailspam.cf',
    'emailspam.ga', 'emailspam.gq', 'emailspam.ml', 'emailspam.tk',
    'emailtemporanea.com', 'emailtemporanea.net', 'emailtemporario.com.br',
    'emailthe.net', 'emailtmp.com', 'emailto.de', 'emailwarden.com',
    'emailx.at.hm', 'emailxfer.com', 'emz.net', 'enterto.com',
    'ephemail.net', 'etranquil.com', 'etranquil.net', 'etranquil.org',
    'evopo.com', 'explodemail.com', 'express.net.ua', 'eyepaste.com',
    'fakeinformation.com', 'fakemail.fr', 'fammix.com', 'fansworldwide.de',
    'fantasymail.de', 'fastacura.com', 'fastchevy.com', 'fastchrysler.com',
    'fastkawasaki.com', 'fastmazda.com', 'fastmitsubishi.com', 'fastnissan.com',
    'fastsubaru.com', 'fastsuzuki.com', 'fasttoyota.com', 'fastyamaha.com',
    'fightallspam.com', 'filzmail.com', 'fizmail.com', 'flyspam.com',
    'fr33mail.info', 'frapmail.com', 'friendlymail.co.uk', 'front14.org',
    'fuckingduh.com', 'fudgerub.com', 'fullchannel.net', 'fux0ringduh.com',
    'garliclife.com', 'geronra.com', 'get1mail.com', 'get2mail.fr',
    'getonemail.com', 'getonemail.net', 'ghosttexter.de', 'gishpuppy.com',
    'goemailgo.com', 'gorillaswithdirtyarmpits.com', 'gotmail.com', 'gotmail.net',
    'gotmail.org', 'gotti.otherinbox.com', 'great-host.in', 'greensloth.com',
    'grr.la', 'gsrv.co.uk', 'guerillamail.biz', 'guerillamail.com',
    'guerillamail.de', 'guerillamail.info', 'guerillamail.net', 'guerillamail.org',
    'guerrillamail.biz', 'guerrillamail.com', 'guerrillamail.de', 'guerrillamail.info',
    'h8s.org', 'haltospam.com', 'harakirimail.com', 'hartbot.de',
    'hatespam.org', 'hellodream.mobi', 'herp.in', 'hidemail.de',
    'hidzz.com', 'hmamail.com', 'hochsitze.com', 'hopemail.biz',
    'hotpop.com', 'hulapla.de', 'hushmail.com', 'ieatspam.eu',
    'ieatspam.info', 'ieh-mail.de', 'ignoremail.com', 'ihateyoualot.info',
    'iheartspam.org', 'imails.info', 'imgof.com', 'imgv.de',
    'imstations.com', 'inbax.tk', 'inbox.si', 'inboxalias.com',
    'inboxclean.com', 'inboxclean.org', 'inboxed.im', 'inboxed.pw',
    'incognitomail.com', 'incognitomail.net', 'incognitomail.org', 'inerted.com',
    'insorg-mail.info', 'instant-mail.de', 'instantemailaddress.com', 'iozak.com',
    'ipoo.org', 'irish2me.com', 'iroid.com', 'iwi.net',
    'jetable.com', 'jetable.fr.nf', 'jetable.net', 'jetable.org',
    'jnxjn.com', 'jourrapide.com', 'jsrsolutions.com', 'k2-herbal-incenses.com',
    'kasmail.com', 'kaspop.com', 'keepmymail.com', 'killmail.com',
    'killmail.net', 'kimsdisk.com', 'kingsq.ga', 'kiois.com',
    'kloap.com', 'kulturbetrieb.info', 'kurzepost.de', 'lawlita.com',
    'leeching.net', 'letthemeatspam.com', 'lhsdv.com', 'lifebyfood.com',
    'link2mail.net', 'litedrop.com', 'loadby.us', 'login-email.ml',
    'lol.ovpn.to', 'lookugly.com', 'lopl.co.cc', 'lortemail.dk',
    'lovemeleaveme.com', 'lr78.com', 'lroid.com', 'lukop.dk',
    'm4ilweb.info', 'maboard.com', 'mail-hierarchie-ede.de', 'mail-temporaire.fr',
    'mail.by', 'mail.mezimages.net', 'mail.zp.ua', 'mail114.net',
    'mail2rss.org', 'mail333.com', 'mail4trash.com', 'mailbidon.com',
    'mailblocks.com', 'mailbucket.org', 'mailcat.biz', 'mailcatch.com',
    'mailde.de', 'mailde.info', 'maildrop.cc', 'maildrop.cf',
    'maildrop.ga', 'maildrop.gq', 'maildrop.ml', 'maildu.de',
    'maildx.com', 'mailed.ro', 'maileme101.com', 'mailexpire.com',
    'mailfa.tk', 'mailforspam.com', 'mailfree.ga', 'mailfree.gq',
    'mailfree.ml', 'mailfreeonline.com', 'mailfs.com', 'mailguard.me',
    'mailhazard.com', 'mailhazard.us', 'mailhz.me', 'mailimate.com',
    'mailin8r.com', 'mailinater.com', 'mailinator.co.uk', 'mailinator.com',
    'mailinator.gq', 'mailinator.info', 'mailinator.net', 'mailinator.org',
]);

/**
 * Check if an email is from a disposable/temporary email service
 */
export function isDisposableEmail(email: string): boolean {
    const domain = email.toLowerCase().split('@')[1];
    if (!domain) return false;

    return DISPOSABLE_EMAIL_DOMAINS.has(domain);
}

/**
 * Validate email format and check if it's disposable
 */
export function validateEmail(email: string): { valid: boolean; error?: string } {
    // Basic format check
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        return { valid: false, error: 'Invalid email format' };
    }

    // Check for disposable email
    if (isDisposableEmail(email)) {
        return { valid: false, error: 'Temporary or disposable emails are not allowed. Please use a permanent email address.' };
    }

    return { valid: true };
}

/**
 * Get the domain list for reference
 */
export function getDisposableDomainCount(): number {
    return DISPOSABLE_EMAIL_DOMAINS.size;
}
