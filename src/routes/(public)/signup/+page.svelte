<script lang="ts">
	import { pick } from '#lib/copy/pick.js';
	import { HEADINGS } from '#lib/copy/voice.js';
	import { enhance } from '$app/forms';
	import { save } from '#lib/ui/save.svelte.js';
	import GlassCard from '#lib/ui/GlassCard.svelte';
	import Icon from '#lib/ui/Icon.svelte';
	import PasswordField from '#lib/ui/PasswordField.svelte';
	import SoloScreen from '#lib/ui/SoloScreen.svelte';
	import type { FieldErrors } from '#lib/types.js';
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();

	// A fresh way of asking each visit (src/lib/copy/voice.ts).
	const sentHeading = pick(HEADINGS.checkEmail);
	const heading = pick(HEADINGS.signUp);
	const submitting = save();
	const errors: FieldErrors<'email' | 'password'> = $derived(
		form && 'errors' in form ? (form.errors ?? {}) : {}
	);
</script>

<svelte:head>
	<title>Sign up · home base</title>
</svelte:head>

{#if form && 'sent' in form && form.sent}
	<SoloScreen
		title={sentHeading}
		lead="We sent a link to {form.email}. Open it on this phone to carry on."
	>
		<p class="aside">
			Nothing there after a minute? Check your junk folder, or <a href="/signup">try again</a>.
		</p>
	</SoloScreen>
{:else}
	<SoloScreen title={heading} lead="Start with your email and a password. Your profile comes next.">
		{#snippet top()}
			<a class="button-quiet" href="/welcome"><Icon name="back" size={18} /> Back</a>
		{/snippet}

		<GlassCard>
			<form method="POST" class="form-stack" use:enhance={submitting.enhance}>
				<label class="field">
					<span class="field-label">Email</span>
					<input
						class="field-input"
						name="email"
						type="email"
						autocomplete="email"
						value={form?.email ?? ''}
						required
						aria-invalid={errors.email ? 'true' : undefined}
					/>
					{#if errors.email}<span class="field-error">{errors.email}</span>{/if}
				</label>

				<PasswordField
					label="Password"
					autocomplete="new-password"
					minlength={10}
					error={errors.password}
					hint="At least 10 characters."
				/>

				{#if form?.message}<p class="form-message" role="alert">{form.message}</p>{/if}

				<button class="button-primary" disabled={submitting.busy}>
					{submitting.busy ? 'Signing up…' : 'Sign up'}
				</button>
			</form>
		</GlassCard>

		{#snippet footer()}
			Already have an account? <a href="/login">Sign in</a>
			<p class="privacy-note">
				Signing up means you’re happy with how home base <a href="/privacy">handles your data</a>.
			</p>
			<p class="privacy-note">
				New here? The <a href="/release-notes">release notes</a> say what’s in home base and how to add
				it to your Home Screen.
			</p>
		{/snippet}
	</SoloScreen>
{/if}

<style>
	.privacy-note {
		margin-top: var(--space-s);
		font-size: var(--text-caption);
		color: var(--colour-text-faint);
	}

	.aside {
		color: var(--colour-text-muted);
	}

	.aside a {
		color: var(--colour-text);
	}
</style>
