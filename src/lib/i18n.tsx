import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Locale } from './types';

/**
 * Lightweight i18n — English + Bangla, architecture ready for more locales.
 * No heavy runtime dependency; dictionaries are plain typed objects and are
 * code-split friendly if they ever grow.
 */

const en = {
  'app.tagline': 'Imagine More. Create Anything.',
  'app.description': 'Your all-in-one AI studio for chat, image and video generation. Simple. Fast. Powerful.',

  // Navigation
  'nav.home': 'Home',
  'nav.chat': 'AI Chat',
  'nav.image': 'AI Image',
  'nav.video': 'AI Video',
  'nav.creations': 'My Creations',
  'nav.plans': 'Plans & Credits',
  'nav.settings': 'Settings',
  'nav.admin': 'Admin Panel',
  'nav.logout': 'Log out',
  'nav.login': 'Log in',
  'nav.signup': 'Sign up',
  'nav.profile': 'Profile',
  'nav.more': 'More',

  // Common
  'common.search': 'Search anything…',
  'common.loading': 'Loading…',
  'common.retry': 'Retry',
  'common.cancel': 'Cancel',
  'common.save': 'Save',
  'common.saving': 'Saving…',
  'common.delete': 'Delete',
  'common.rename': 'Rename',
  'common.close': 'Close',
  'common.back': 'Back',
  'common.next': 'Next',
  'common.optional': 'optional',
  'common.required': 'Required',
  'common.credits': 'credits',
  'common.credit': 'credit',
  'common.free': 'Free',
  'common.premium': 'Premium',
  'common.viewAll': 'View All',
  'common.new': 'New',
  'common.send': 'Send',
  'common.copy': 'Copy',
  'common.copied': 'Copied!',
  'common.comingSoon': 'Coming soon',
  'common.notConfigured': 'Provider not configured',
  'common.ready': 'Ready',
  'common.theme.dark': 'Dark',
  'common.theme.light': 'Light',
  'common.language': 'Language',
  'common.error': 'Something went wrong',
  'common.success': 'Success',

  // Home
  'home.startCreating': 'Start Creating',
  'home.aiChat.title': 'AI Chat',
  'home.aiChat.desc': 'Chat with the most advanced AI models',
  'home.aiChat.cta': 'Start Chat',
  'home.aiImage.title': 'AI Image',
  'home.aiImage.desc': 'Create stunning images from text or ideas',
  'home.aiImage.cta': 'Generate Image',
  'home.aiVideo.title': 'AI Video',
  'home.aiVideo.desc': 'Turn your ideas into amazing videos',
  'home.aiVideo.cta': 'Create Video',
  'home.myCreations': 'My Creations',
  'home.plansBanner.title': 'Free & Premium Plans',
  'home.plansBanner.desc': 'Choose the plan that fits your needs',
  'home.plansBanner.cta': 'View Plans',
  'home.feature.unlimited': 'Unlimited Possibilities',
  'home.feature.secure': 'Secure & Private',
  'home.feature.fast': 'Fast & Reliable',
  'home.emptyCreations': 'Your creations will appear here once you generate images or videos.',
  'home.emptyCreationsCta': 'Explore AI Image',

  // Auth
  'auth.login.title': 'Welcome back',
  'auth.login.subtitle': 'Log in to continue creating',
  'auth.signup.title': 'Create your account',
  'auth.signup.subtitle': 'Start creating with CreateMind',
  'auth.email': 'Email address',
  'auth.password': 'Password',
  'auth.confirmPassword': 'Confirm password',
  'auth.displayName': 'Display name',
  'auth.forgot': 'Forgot password?',
  'auth.noAccount': "Don't have an account?",
  'auth.haveAccount': 'Already have an account?',
  'auth.reset.title': 'Reset your password',
  'auth.reset.subtitle': 'We will email you a secure reset link',
  'auth.reset.send': 'Send reset link',
  'auth.reset.done': 'Check your email — if an account exists, a reset link is on its way.',
  'auth.verify.title': 'Verify your email',
  'auth.verify.subtitle': 'We sent you a confirmation link. Click it, then come back and log in.',
  'auth.verify.resend': 'Resend verification email',
  'auth.logout.confirm': 'Log out of CreateMind?',
  'auth.error.invalidCreds': 'Invalid email or password.',
  'auth.error.emailTaken': 'An account with this email already exists.',
  'auth.error.weakPassword': 'Password must be at least 8 characters.',
  'auth.error.mismatch': 'Passwords do not match.',
  'auth.redirecting': 'Redirecting…',

  // Chat
  'chat.title': 'AI Chat',
  'chat.subtitle': 'Talk to open-source AI models',
  'chat.new': 'New chat',
  'chat.empty.title': 'Start a new conversation',
  'chat.empty.desc': 'Ask anything — ideas, code, writing, summaries and more.',
  'chat.input.placeholder': 'Message CreateMind…',
  'chat.models': 'Models',
  'chat.selectModel': 'Select a model',
  'chat.noModels': 'No chat models are enabled yet.',
  'chat.noModels.hint': 'An administrator can enable models in the Admin Panel → Models.',
  'chat.conversations': 'Conversations',
  'chat.noConversations': 'No conversations yet.',
  'chat.deleteConfirm': 'Delete this conversation? This cannot be undone.',
  'chat.renameTitle': 'Rename conversation',
  'chat.error.send': 'Failed to send message.',
  'chat.error.balance': 'Insufficient credits for this model.',
  'chat.error.provider': 'AI provider is not configured on the server.',
  'chat.regen': 'Regenerate',
  'chat.chargeInfo': 'This model costs {n} credits per message',
  'chat.balance': 'Balance: {n} credits',
  'chat.generating': 'Thinking…',
  'chat.retry': 'Retry sending',
  'chat.streamInterrupted': 'The response was interrupted. No credits were charged.',
  'chat.you': 'You',
  'chat.assistant': 'CreateMind',
  'chat.loadMore': 'Load earlier messages',
  'chat.sendMessageFirst': 'Type a message first.',

  // Image / Video (Part 2 scope — UI is real, generation arrives in Part 2)
  'image.title': 'AI Image',
  'image.subtitle': 'Turn text into stunning visuals',
  'image.prompt': 'Describe your image',
  'image.prompt.placeholder': 'A serene mountain lake at sunrise, cinematic lighting…',
  'image.generate': 'Generate Image',
  'image.part2': 'Image generation workers ship in Part 2 of the platform build. This page will create real images through the cloud job queue once that lands.',
  'image.empty': 'No image models are configured yet.',
  'video.title': 'AI Video',
  'video.subtitle': 'Bring your ideas to life in motion',
  'video.prompt': 'Describe your video',
  'video.prompt.placeholder': 'A timelapse of clouds moving over a neon city…',
  'video.generate': 'Create Video',
  'video.part2': 'Video generation workers ship in Part 2 of the platform build. This page will render real videos through the cloud job queue once that lands.',
  'video.empty': 'No video models are configured yet.',

  // Creations
  'creations.title': 'My Creations',
  'creations.subtitle': 'Everything you generate lives here',
  'creations.empty.title': 'Nothing here yet',
  'creations.empty.desc': 'Generated images and videos will appear here.',
  'creations.filter.all': 'All',
  'creations.filter.image': 'Images',
  'creations.filter.video': 'Videos',
  'creations.download': 'Download',
  'creations.share': 'Share',

  // Plans & Credits
  'plans.title': 'Plans & Credits',
  'plans.subtitle': 'Track your balance and usage',
  'plans.balance': 'Credit balance',
  'plans.used': 'Credits used',
  'plans.currentPlan': 'Current plan',
  'plans.chooseFree': 'Start free',
  'plans.choosePremium': 'Go Premium',
  'plans.premiumNote': 'Premium unlocks premium models and higher limits. Payment activation requires explicit owner approval and is not enabled yet.',
  'plans.usageHistory': 'Usage history',
  'plans.noUsage': 'No usage recorded yet.',
  'plans.free.title': 'Free',
  'plans.free.desc': 'For exploring the platform',
  'plans.premium.title': 'Premium',
  'plans.premium.desc': 'For heavy creators',
  'plans.monthlyCredits': '{n} credits / month',
  'plans.signupBonus': '{n} bonus credits on signup',

  // Settings
  'settings.title': 'Settings',
  'settings.profile': 'Profile',
  'settings.appearance': 'Appearance',
  'settings.language': 'Language',
  'settings.security': 'Security',
  'settings.changePassword': 'Change password',
  'settings.currentPassword': 'Current password',
  'settings.newPassword': 'New password',
  'settings.passwordUpdated': 'Password updated successfully.',
  'settings.profileSaved': 'Profile saved.',
  'settings.username': 'Username',
  'settings.usernameHint': 'Lowercase letters, numbers and underscores (3–30 characters).',
  'settings.about': 'About',
  'settings.version': 'Version {n}',

  // Admin
  'admin.title': 'Admin Panel',
  'admin.subtitle': 'Manage users, models, plans and credits',
  'admin.tab.users': 'Users',
  'admin.tab.roles': 'Roles',
  'admin.tab.models': 'Models',
  'admin.tab.plans': 'Plans',
  'admin.tab.credits': 'Credits',
  'admin.tab.usage': 'Usage',
  'admin.users.title': 'User overview',
  'admin.users.search': 'Search users…',
  'admin.users.empty': 'No users found.',
  'admin.users.joined': 'Joined',
  'admin.roles.title': 'Role management',
  'admin.roles.grant': 'Grant admin',
  'admin.roles.revoke': 'Revoke admin',
  'admin.roles.admin': 'Admin',
  'admin.roles.user': 'User',
  'admin.roles.warn': 'Role changes take effect on the user’s next session refresh.',
  'admin.models.title': 'Model catalog',
  'admin.models.add': 'Add model',
  'admin.models.enabled': 'Enabled',
  'admin.models.disabled': 'Disabled',
  'admin.models.cost': 'Credits / msg',
  'admin.models.premium': 'Premium only',
  'admin.plans.title': 'Plan configuration',
  'admin.plans.monthly': 'Monthly credits',
  'admin.plans.features': 'Features (one per line)',
  'admin.credits.title': 'Credit adjustments',
  'admin.credits.user': 'User ID or email',
  'admin.credits.amount': 'Amount (use negative to deduct)',
  'admin.credits.note': 'Note',
  'admin.credits.apply': 'Apply adjustment',
  'admin.usage.title': 'Recent usage',
  'admin.usage.empty': 'No usage events yet.',
  'admin.denied': 'You need administrator access to view this page.',

  // Notifications / search
  'notifications.title': 'Recent activity',
  'notifications.empty': 'No recent activity.',
  'notifications.creditUsed': 'Used {n} credits',
  'search.noResults': 'No results for “{q}”',
  'search.pages': 'Pages',
  'search.conversations': 'Conversations',
} as const;

export type MessageKey = keyof typeof en;
type Dictionary = Record<MessageKey, string>;

const bn: Dictionary = {
  'app.tagline': 'বেশি কল্পনা করুন। যেকোনো কিছু তৈরি করুন।',
  'app.description': 'চ্যাট, ইমেজ ও ভিডিও জেনারেশনের জন্য আপনার অল-ইন-ওয়ান স্টুডিও। সহজ। দ্রুত। শক্তিশালী।',

  'nav.home': 'হোম',
  'nav.chat': 'AI চ্যাট',
  'nav.image': 'AI ইমেজ',
  'nav.video': 'AI ভিডিও',
  'nav.creations': 'আমার সৃষ্টিসমূহ',
  'nav.plans': 'প্ল্যান ও ক্রেডিট',
  'nav.settings': 'সেটিংস',
  'nav.admin': 'অ্যাডমিন প্যানেল',
  'nav.logout': 'লগ আউট',
  'nav.login': 'লগ ইন',
  'nav.signup': 'নিবন্ধন করুন',
  'nav.profile': 'প্রোফাইল',
  'nav.more': 'আরও',

  'common.search': 'যেকোনো কিছু খুঁজুন…',
  'common.loading': 'লোড হচ্ছে…',
  'common.retry': 'আবার চেষ্টা করুন',
  'common.cancel': 'বাতিল',
  'common.save': 'সংরক্ষণ',
  'common.saving': 'সংরক্ষণ হচ্ছে…',
  'common.delete': 'মুছুন',
  'common.rename': 'নাম বদলান',
  'common.close': 'বন্ধ',
  'common.back': 'ফিরে যান',
  'common.next': 'পরবর্তী',
  'common.optional': 'ঐচ্ছিক',
  'common.required': 'আবশ্যক',
  'common.credits': 'ক্রেডিট',
  'common.credit': 'ক্রেডিট',
  'common.free': 'ফ্রি',
  'common.premium': 'প্রিমিয়াম',
  'common.viewAll': 'সব দেখুন',
  'common.new': 'নতুন',
  'common.send': 'পাঠান',
  'common.copy': 'কপি',
  'common.copied': 'কপি হয়েছে!',
  'common.comingSoon': 'শীঘ্রই আসছে',
  'common.notConfigured': 'প্রোভাইডার কনফিগার করা নেই',
  'common.ready': 'প্রস্তুত',
  'common.theme.dark': 'ডার্ক',
  'common.theme.light': 'লাইট',
  'common.language': 'ভাষা',
  'common.error': 'কিছু একটা সমস্যা হয়েছে',
  'common.success': 'সফল',

  'home.startCreating': 'তৈরি শুরু করুন',
  'home.aiChat.title': 'AI চ্যাট',
  'home.aiChat.desc': 'সবচেয়ে উন্নত AI মডেলের সাথে কথা বলুন',
  'home.aiChat.cta': 'চ্যাট শুরু',
  'home.aiImage.title': 'AI ইমেজ',
  'home.aiImage.desc': 'টেক্সট থেকে চমৎকার ছবি তৈরি করুন',
  'home.aiImage.cta': 'ছবি তৈরি করুন',
  'home.aiVideo.title': 'AI ভিডিও',
  'home.aiVideo.desc': 'আপনার আইডিয়াকে দুর্দান্ত ভিডিতে রূপ দিন',
  'home.aiVideo.cta': 'ভিডিও তৈরি করুন',
  'home.myCreations': 'আমার সৃষ্টিসমূহ',
  'home.plansBanner.title': 'ফ্রি ও প্রিমিয়াম প্ল্যান',
  'home.plansBanner.desc': 'আপনার উপযুক্ত প্ল্যানটি বেছে নিন',
  'home.plansBanner.cta': 'প্ল্যান দেখুন',
  'home.feature.unlimited': 'অসীম সম্ভাবনা',
  'home.feature.secure': 'নিরাপদ ও প্রাইভেট',
  'home.feature.fast': 'দ্রুত ও নির্ভরযোগ্য',
  'home.emptyCreations': 'ইমেজ বা ভিডিও তৈরি করলে আপনার সৃষ্টিগুলো এখানে দেখা যাবে।',
  'home.emptyCreationsCta': 'AI ইমেজ দেখুন',

  'auth.login.title': 'ফিরে এসেছেন',
  'auth.login.subtitle': 'চালিয়ে যেতে লগ ইন করুন',
  'auth.signup.title': 'আপনার অ্যাকাউন্ট তৈরি করুন',
  'auth.signup.subtitle': 'CreateMind দিয়ে তৈরি শুরু করুন',
  'auth.email': 'ইমেইল ঠিকানা',
  'auth.password': 'পাসওয়ার্ড',
  'auth.confirmPassword': 'পাসওয়ার্ড নিশ্চিত করুন',
  'auth.displayName': 'ডিসপ্লে নাম',
  'auth.forgot': 'পাসওয়ার্ড ভুলে গেছেন?',
  'auth.noAccount': 'অ্যাকাউন্ট নেই?',
  'auth.haveAccount': 'ইতিমধ্যে অ্যাকাউন্ট আছে?',
  'auth.reset.title': 'পাসওয়ার্ড রিসেট করুন',
  'auth.reset.subtitle': 'আমরা আপনাকে একটি নিরাপদ রিসেট লিংক ইমেইল করব',
  'auth.reset.send': 'রিসেট লিংক পাঠান',
  'auth.reset.done': 'ইমেইল চেক করুন — অ্যাকাউন্ট থাকলে রিসেট লিংক পাঠানো হবে।',
  'auth.verify.title': 'ইমেইল যাচাই করুন',
  'auth.verify.subtitle': 'আমরা আপনাকে একটি নিশ্চিতকরণ লিংক পাঠিয়েছি। এটি ক্লিক করে ফিরে এসে লগ ইন করুন।',
  'auth.verify.resend': 'যাচাইকরণ ইমেইল আবার পাঠান',
  'auth.logout.confirm': 'CreateMind থেকে লগ আউট করবেন?',
  'auth.error.invalidCreds': 'ইমেইল বা পাসওয়ার্ড সঠিক নয়।',
  'auth.error.emailTaken': 'এই ইমেইলে ইতিমধ্যে একটি অ্যাকাউন্ট আছে।',
  'auth.error.weakPassword': 'পাসওয়ার্ড অন্তত ৮ অক্ষরের হতে হবে।',
  'auth.error.mismatch': 'পাসওয়ার্ড মিলছে না।',
  'auth.redirecting': 'রিডাইরেক্ট হচ্ছে…',

  'chat.title': 'AI চ্যাট',
  'chat.subtitle': 'ওপেন-সোর্স AI মডেলের সাথে কথা বলুন',
  'chat.new': 'নতুন চ্যাট',
  'chat.empty.title': 'নতুন কথোপকথন শুরু করুন',
  'chat.empty.desc': 'যা খুশি জিজ্ঞাসা করুন — আইডিয়া, কোড, লেখা, সারসংক্ষেপ ও আরও অনেক কিছু।',
  'chat.input.placeholder': 'CreateMind-এ বার্তা লিখুন…',
  'chat.models': 'মডেল',
  'chat.selectModel': 'মডেল বেছে নিন',
  'chat.noModels': 'কোনো চ্যাট মডেল এখনো চালু করা হয়নি।',
  'chat.noModels.hint': 'অ্যাডমিন প্যানেল → মডেল থেকে অ্যাডমিন মডেল চালু করতে পারেন।',
  'chat.conversations': 'কথোপকথন',
  'chat.noConversations': 'এখনো কোনো কথোপকথন নেই।',
  'chat.deleteConfirm': 'এই কথোপকথনটি মুছবেন? এটি ফিরিয়ে আনা যাবে না।',
  'chat.renameTitle': 'কথোপকথনের নাম বদলান',
  'chat.error.send': 'বার্তা পাঠানো যায়নি।',
  'chat.error.balance': 'এই মডেলের জন্য পর্যাপ্ত ক্রেডিট নেই।',
  'chat.error.provider': 'সার্ভারে AI প্রোভাইডার কনফিগার করা নেই।',
  'chat.regen': 'আবার তৈরি করুন',
  'chat.chargeInfo': 'এই মডেল প্রতি বার্তায় {n} ক্রেডিট নেয়',
  'chat.balance': 'ব্যালান্স: {n} ক্রেডিট',
  'chat.generating': 'ভাবছে…',
  'chat.retry': 'আবার পাঠান',
  'chat.streamInterrupted': 'উত্তরটি বিচ্ছিন্ন হয়েছে। কোনো ক্রেডিট কাটা হয়নি।',
  'chat.you': 'আপনি',
  'chat.assistant': 'CreateMind',
  'chat.loadMore': 'আগের বার্তা দেখুন',
  'chat.sendMessageFirst': 'আগে একটি বার্তা লিখুন।',

  'image.title': 'AI ইমেজ',
  'image.subtitle': 'টেক্সটকে চমৎকার দৃশ্যে রূপ দিন',
  'image.prompt': 'আপনার ছবিটি বর্ণনা করুন',
  'image.prompt.placeholder': 'সূর্যোদয়ে পাহাড়ি হ্রদ, সিনেমাটিক আলো…',
  'image.generate': 'ছবি তৈরি করুন',
  'image.part2': 'ইমেজ জেনারেশন ওয়ার্কার প্ল্যাটফর্মের পার্ট ২-এ আসবে। ক্লাউড জব কিউ চালু হলে এই পৃষ্ঠা সত্যিকারের ছবি তৈরি করবে।',
  'image.empty': 'কোনো ইমেজ মডেল কনফিগার করা নেই।',
  'video.title': 'AI ভিডিও',
  'video.subtitle': 'গতিতে আপনার আইডিয়া বাস্তবায়ন করুন',
  'video.prompt': 'আপনার ভিডিওটি বর্ণনা করুন',
  'video.prompt.placeholder': 'নিয়ন শহরের উপরে মেঘের টাইমল্যাপস…',
  'video.generate': 'ভিডিও তৈরি করুন',
  'video.part2': 'ভিডিও জেনারেশন ওয়ার্কার প্ল্যাটফর্মের পার্ট ২-এ আসবে। ক্লাউড জব কিউ চালু হলে এই পৃষ্ঠা সত্যিকারের ভিডিও রেন্ডার করবে।',
  'video.empty': 'কোনো ভিডিও মডেল কনফিগার করা নেই।',

  'creations.title': 'আমার সৃষ্টিসমূহ',
  'creations.subtitle': 'আপনার তৈরি সবকিছু এখানে থাকে',
  'creations.empty.title': 'এখনো কিছু নেই',
  'creations.empty.desc': 'তৈরি করা ইমেজ ও ভিডিও এখানে দেখা যাবে।',
  'creations.filter.all': 'সব',
  'creations.filter.image': 'ছবি',
  'creations.filter.video': 'ভিডিও',
  'creations.download': 'ডাউনলোড',
  'creations.share': 'শেয়ার',

  'plans.title': 'প্ল্যান ও ক্রেডিট',
  'plans.subtitle': 'আপনার ব্যালান্স ও ব্যবহার ট্র্যাক করুন',
  'plans.balance': 'ক্রেডিট ব্যালান্স',
  'plans.used': 'ব্যবহৃত ক্রেডিট',
  'plans.currentPlan': 'বর্তমান প্ল্যান',
  'plans.chooseFree': 'ফ্রি শুরু করুন',
  'plans.choosePremium': 'প্রিমিয়াম নিন',
  'plans.premiumNote': 'প্রিমিয়াম প্রিমিয়াম মডেল ও বেশি লিমিট খোলে। পেমেন্ট চালু করতে মালিকের স্পষ্ট অনুমোদন লাগবে — এখনো চালু করা হয়নি।',
  'plans.usageHistory': 'ব্যবহারের ইতিহাস',
  'plans.noUsage': 'এখনো কোনো ব্যবহার নথিভুক্ত হয়নি।',
  'plans.free.title': 'ফ্রি',
  'plans.free.desc': 'প্ল্যাটফর্ম ঘুরে দেখার জন্য',
  'plans.premium.title': 'প্রিমিয়াম',
  'plans.premium.desc': 'বেশি ব্যবহারকারীদের জন্য',
  'plans.monthlyCredits': '{n} ক্রেডিট / মাস',
  'plans.signupBonus': 'নিবন্ধনে {n} বোনাস ক্রেডিট',

  'settings.title': 'সেটিংস',
  'settings.profile': 'প্রোফাইল',
  'settings.appearance': 'চেহারা',
  'settings.language': 'ভাষা',
  'settings.security': 'নিরাপত্তা',
  'settings.changePassword': 'পাসওয়ার্ড পরিবর্তন',
  'settings.currentPassword': 'বর্তমান পাসওয়ার্ড',
  'settings.newPassword': 'নতুন পাসওয়ার্ড',
  'settings.passwordUpdated': 'পাসওয়ার্ড সফলভাবে আপডেট হয়েছে।',
  'settings.profileSaved': 'প্রোফাইল সংরক্ষিত হয়েছে।',
  'settings.username': 'ইউজারনেম',
  'settings.usernameHint': 'ছোট হাতের অক্ষর, সংখ্যা ও আন্ডারস্কোর (৩–৩০ অক্ষর)।',
  'settings.about': 'সম্পর্কে',
  'settings.version': 'সংস্করণ {n}',

  'admin.title': 'অ্যাডমিন প্যানেল',
  'admin.subtitle': 'ব্যবহারকারী, মডেল, প্ল্যান ও ক্রেডিট পরিচালনা',
  'admin.tab.users': 'ব্যবহারকারী',
  'admin.tab.roles': 'ভূমিকা',
  'admin.tab.models': 'মডেল',
  'admin.tab.plans': 'প্ল্যান',
  'admin.tab.credits': 'ক্রেডিট',
  'admin.tab.usage': 'ব্যবহার',
  'admin.users.title': 'ব্যবহারকারী সংক্ষিপ্ত বিবরণ',
  'admin.users.search': 'ব্যবহারকারী খুঁজুন…',
  'admin.users.empty': 'কোনো ব্যবহারকারী পাওয়া যায়নি।',
  'admin.users.joined': 'যোগদান',
  'admin.roles.title': 'ভূমিকা ব্যবস্থাপনা',
  'admin.roles.grant': 'অ্যাডমিন দিন',
  'admin.roles.revoke': 'অ্যাডমিন তুলে নিন',
  'admin.roles.admin': 'অ্যাডমিন',
  'admin.roles.user': 'ব্যবহারকারী',
  'admin.roles.warn': 'ভূমিকার পরিবর্তন পরবর্তী সেশন রিফ্রেশে কার্যকর হবে।',
  'admin.models.title': 'মডেল ক্যাটালগ',
  'admin.models.add': 'মডেল যোগ',
  'admin.models.enabled': 'চালু',
  'admin.models.disabled': 'বন্ধ',
  'admin.models.cost': 'ক্রেডিট / বার্তা',
  'admin.models.premium': 'শুধু প্রিমিয়াম',
  'admin.plans.title': 'প্ল্যান কনফিগারেশন',
  'admin.plans.monthly': 'মাসিক ক্রেডিট',
  'admin.plans.features': 'ফিচার (প্রতি লাইনে একটি)',
  'admin.credits.title': 'ক্রেডিট সমন্বয়',
  'admin.credits.user': 'ইউজার আইডি বা ইমেইল',
  'admin.credits.amount': 'পরিমাণ (কাটতে ঋণাত্মক দিন)',
  'admin.credits.note': 'নোট',
  'admin.credits.apply': 'সমন্বয় প্রয়োগ',
  'admin.usage.title': 'সাম্প্রতিক ব্যবহার',
  'admin.usage.empty': 'এখনো কোনো ব্যবহার ইভেন্ট নেই।',
  'admin.denied': 'এই পৃষ্ঠা দেখতে অ্যাডমিন অনুমতি লাগবে।',

  'notifications.title': 'সাম্প্রতিক কার্যক্রম',
  'notifications.empty': 'সাম্প্রতিক কোনো কার্যক্রম নেই।',
  'notifications.creditUsed': '{n} ক্রেডিট ব্যবহৃত',
  'search.noResults': '“{q}” এর জন্য কোনো ফলাফল নেই',
  'search.pages': 'পৃষ্ঠা',
  'search.conversations': 'কথোপকথন',
};

const dictionaries: Record<Locale, Dictionary> = { en: en as unknown as Dictionary, bn };

export function translate(locale: Locale, key: MessageKey, vars?: Record<string, string | number>): string {
  const dict = dictionaries[locale] ?? dictionaries.en;
  let text = dict[key] ?? dictionaries.en[key] ?? key;
  if (vars) {
    for (const [name, value] of Object.entries(vars)) {
      text = text.replaceAll(`{${name}}`, String(value));
    }
  }
  return text;
}

interface I18nContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

const LOCALE_STORAGE_KEY = 'createmind.locale';

export function I18nProvider({
  children,
  initialLocale,
}: {
  children: ReactNode;
  initialLocale?: Locale;
}) {
  const [locale, setLocaleState] = useState<Locale>(() => {
    if (initialLocale) return initialLocale;
    try {
      const stored = localStorage.getItem(LOCALE_STORAGE_KEY);
      if (stored === 'en' || stored === 'bn') return stored;
    } catch {
      /* storage unavailable */
    }
    return 'en';
  });

  // Re-sync when the signed-in profile locale changes.
  useEffect(() => {
    if (initialLocale && initialLocale !== locale) setLocaleState(initialLocale);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialLocale]);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, next);
    } catch {
      /* storage unavailable */
    }
    document.documentElement.lang = next;
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      setLocale,
      t: (key, vars) => translate(locale, key, vars),
    }),
    [locale, setLocale],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within I18nProvider');
  return ctx;
}

export const dictionariesForTests = { en, bn };
