import packageInfo from '../package.json';

import { css, html, LitElement, PropertyValues, TemplateResult } from 'lit';
import { property, query } from 'lit/decorators.js';

import { hasTemplate, REGISTRY_UPDATED, renderTemplate } from 'ha-nunjucks';

import { BaseCustomFeature } from './classes/base-custom-feature';
import './classes/custom-feature-dropdown';
import './classes/custom-feature-input';
import './classes/custom-feature-selector';
import './classes/custom-feature-slider';
import './classes/custom-feature-spinbox';
import './classes/custom-feature-toggle';
import { CustomFeaturesCard } from './custom-features-card';
import { CustomFeaturesCardEditor } from './custom-features-card-editor';
import { CustomFeaturesRowEditor } from './custom-features-row-editor';
import {
	FeatureContext,
	HomeAssistant,
	StateObj,
} from './models/interfaces/HomeAssistant';
import { CardFeatureType, IConfig, IEntry } from './models/interfaces/IConfig';
import { buildStyles } from './utils/styles';

console.info(
	`%c CUSTOM-CARD-FEATURES-FOR-TILES-AND-MORE v${packageInfo.version}`,
	'color: white; font-weight: bold; background: cornflowerblue',
);

export class CustomFeaturesRow extends LitElement {
	@property() hass!: HomeAssistant;
	@property() config!: IConfig;
	@property() context?: FeatureContext;
	@property() stateObj?: StateObj;

	@query('.row') row?: HTMLElement;

	styles: string = '';
	entryTypes: CardFeatureType[] = [];

	rtl: boolean = false;
	winAbort?: AbortController;

	static getConfigElement() {
		return document.createElement('custom-features-row-editor');
	}

	static getStubConfig() {
		return {
			type: 'custom:service-call', // Use old type to not break old configs
			entries: [],
		};
	}

	setConfig(config: IConfig) {
		if (!config) {
			throw new Error('Invalid configuration');
		}
		config = structuredClone(config);

		// Rename buttons to entries
		config.entries = config.entries ?? [];
		if ('buttons' in config) {
			config.entries.push(...(config as Record<'buttons', IEntry[]>).buttons);
		}

		this.config = config;
	}

	renderTemplate(
		str: string | number | boolean,
		context?: object,
	): string | number | boolean {
		if (!hasTemplate(str)) {
			return str;
		}

		context = {
			render: (str2: string) => this.renderTemplate(str2, context),
			...context,
		};

		try {
			return renderTemplate(this.hass, str as string, context, false);
		} catch (e) {
			console.error(e);
			return '';
		}
	}

	render() {
		if (!this.config || !this.hass) {
			return html``;
		}

		const row: TemplateResult[] = [];
		for (const [i, entry] of this.config.entries.entries()) {
			switch (this.entryTypes[i]) {
				case 'toggle':
					row.push(
						html`<custom-feature-toggle
							.hass=${this.hass}
							.config=${entry}
							.stateObj=${this.stateObj}
						></custom-feature-toggle>`,
					);
					break;
				case 'input':
					row.push(
						html`<custom-feature-input
							.hass=${this.hass}
							.config=${entry}
							.stateObj=${this.stateObj}
						></custom-feature-input>`,
					);
					break;
				case 'spinbox':
					row.push(
						html`<custom-feature-spinbox
							.hass=${this.hass}
							.config=${entry}
							.stateObj=${this.stateObj}
						></custom-feature-spinbox>`,
					);
					break;
				case 'slider':
					row.push(
						html`<custom-feature-slider
							.hass=${this.hass}
							.config=${entry}
							.stateObj=${this.stateObj}
						></custom-feature-slider>`,
					);
					break;
				case 'selector':
					row.push(
						html`<custom-feature-selector
							.hass=${this.hass}
							.config=${entry}
							.stateObj=${this.stateObj}
						></custom-feature-selector>`,
					);
					break;
				case 'dropdown':
					row.push(
						html`<custom-feature-dropdown
							.hass=${this.hass}
							.config=${entry}
							.stateObj=${this.stateObj}
						></custom-feature-dropdown>`,
					);
					break;
				case 'button':
				default:
					row.push(
						html`<custom-feature-button
							.hass=${this.hass}
							.config=${entry}
							.stateObj=${this.stateObj}
						></custom-feature-button>`,
					);
					break;
			}
		}

		return html`<div class="row">${row}</div>
			${buildStyles(this.styles)}`;
	}

	willUpdate() {
		this.stateObj = {
			...this.context,
			...this.stateObj,
		} as StateObj;

		this.rtl = getComputedStyle(this).direction == 'rtl';
		if (this.rtl) {
			this.setAttribute('dir', 'rtl');
		}
	}

	shouldUpdate(changedProperties: PropertyValues) {
		if (
			changedProperties.has('hass') ||
			changedProperties.has('context') ||
			changedProperties.has('stateObj') ||
			changedProperties.size == 0
		) {
			this.setAttribute('theme', this.hass.themes.darkMode ? 'dark' : 'light');

			const context = {
				config: { ...this.config, entity: this.stateObj?.entity_id },
				stateObj: this.stateObj,
			};
			const styles = this.renderTemplate(
				this.config.styles as string,
				context,
			) as string;

			const entryTypes: CardFeatureType[] = [];
			for (const entry of this.config.entries) {
				const context = {
					config: {
						...entry,
						entity: '',
						attribute: '',
						stateObj: this.stateObj,
					},
				};
				context.config.entity = this.renderTemplate(
					entry.entity_id ?? '',
					context,
				) as string;
				context.config.attribute = this.renderTemplate(
					entry.value_attribute ?? 'state',
					context,
				) as string;

				entryTypes.push(
					String(
						this.renderTemplate(entry.type as string, context) ?? 'button',
					).toLowerCase() as CardFeatureType,
				);
			}

			if (
				styles != this.styles ||
				entryTypes.toString() != this.entryTypes.toString()
			) {
				this.styles = styles;
				this.entryTypes = entryTypes;
				return true;
			}
		}

		if (
			changedProperties.has('config') &&
			JSON.stringify(this.config) !=
				JSON.stringify(changedProperties.get('config'))
		) {
			return true;
		}

		// Update child hass objects if not updating
		for (const child of this.row?.children || []) {
			(child as BaseCustomFeature).hass = this.hass;
			if (this.stateObj) {
				(child as BaseCustomFeature).stateObj = this.stateObj;
			}
		}

		return false;
	}

	onAttributeEvent(e: Event) {
		const attributes = e.detail?.attributes;
		if (
			typeof attributes == 'object' &&
			attributes != null &&
			!Array.isArray(attributes) &&
			Object.keys(attributes).length
		) {
			for (const [key, values] of Object.entries(attributes)) {
				let value: string | undefined;
				if (Array.isArray(values)) {
					value =
						values[values.findIndex((v) => v == this.getAttribute(key)) + 1];
					if (
						(typeof value != 'string' && !value) ||
						this.getAttribute(key) == value
					) {
						this.removeAttribute(key);
					} else {
						this.setAttribute(key, value);
					}
				} else {
					value = values as string;
					this.setAttribute(key, value);
				}
			}
		}
	}

	firstUpdated() {
		this.addEventListener('cf-attributes', this.onAttributeEvent);
	}

	connectedCallback() {
		super.connectedCallback();
		this.winAbort = new AbortController();
		window.addEventListener(REGISTRY_UPDATED, () => this.requestUpdate(), {
			signal: this.winAbort.signal,
		});
	}

	disconnectedCallback() {
		super.disconnectedCallback();
		this.winAbort?.abort();
	}

	static get styles() {
		return css`
			:host {
				-webkit-tap-highlight-color: transparent;
				-webkit-tap-highlight-color: rgba(0, 0, 0, 0);
				--mdc-icon-size: 20px;
				--md-sys-motion-expressive-spatial-fast: 350ms
					cubic-bezier(0.42, 1.67, 0.21, 0.9);
				--md-sys-motion-expressive-spatial-default: 500ms
					cubic-bezier(0.38, 1.21, 0.22, 1);
				--md-sys-motion-expressive-effects-fast: 150ms
					cubic-bezier(0.31, 0.94, 0.34, 1);
				--md-sys-motion-expressive-effects-default: 200ms
					cubic-bezier(0.34, 0.8, 0.34, 1);
			}
			.row {
				display: flex;
				flex-flow: row;
				justify-content: center;
				align-items: center;
				padding: 0;
				gap: var(--feature-button-spacing, 12px);
				width: auto;
			}

			/* Material Design 3 Backups */
			:host([theme='light']) {
				--ha-sys-color-primary: var(--ha-color-primary-40);
				--ha-sys-color-on-primary: var(--ha-color-white);
				--ha-sys-color-primary-container: var(--ha-color-primary-90);
				--ha-sys-color-on-primary-container: var(--ha-color-primary-30);
				--ha-sys-color-secondary: var(--ha-color-orange-40);
				--ha-sys-color-on-secondary: var(--ha-color-white);
				--ha-sys-color-secondary-container: var(--ha-color-orange-90);
				--ha-sys-color-on-secondary-container: var(--ha-color-orange-30);
				--ha-sys-color-tertiary: var(--ha-color-red-40);
				--ha-sys-color-on-tertiary: var(--ha-color-white);
				--ha-sys-color-tertiary-container: var(--ha-color-red-90);
				--ha-sys-color-on-tertiary-container: var(--ha-color-red-30);
				--ha-sys-color-surface: var(--ha-color-neutral-95);
				--ha-sys-color-on-surface: var(--ha-color-neutral-10);
				--ha-sys-color-surface-container: var(--ha-color-neutral-95);
				--ha-sys-color-outline: var(--ha-color-neutral-50);
			}
			:host([theme='dark']) {
				--ha-sys-color-primary: var(--ha-color-primary-80);
				--ha-sys-color-on-primary: var(--ha-color-primary-20);
				--ha-sys-color-primary-container: var(--ha-color-primary-30);
				--ha-sys-color-on-primary-container: var(--ha-color-primary-90);
				--ha-sys-color-secondary: var(--ha-color-orange-80);
				--ha-sys-color-on-secondary: var(--ha-color-orange-20);
				--ha-sys-color-secondary-container: var(--ha-color-orange-30);
				--ha-sys-color-on-secondary-container: var(--ha-color-orange-90);
				--ha-sys-color-tertiary: var(--ha-color-red-80);
				--ha-sys-color-on-tertiary: var(--ha-color-red-20);
				--ha-sys-color-tertiary-container: var(--ha-color-red-30);
				--ha-sys-color-on-tertiary-container: var(--ha-color-red-90);
				--ha-sys-color-surface: var(--ha-color-neutral-05);
				--ha-sys-color-on-surface: var(--ha-color-neutral-90);
				--ha-sys-color-surface-container: var(--ha-color-neutral-10);
				--ha-sys-color-outline: var(--ha-color-neutral-60);
			}
		`;
	}
}

customElements.define('custom-features-row-editor', CustomFeaturesRowEditor);
customElements.define('service-call', CustomFeaturesRow); // Original name to not break old configs
window.customCardFeatures ||= [];
window.customCardFeatures.push({
	type: 'service-call',
	name: 'Custom features row',
	configurable: true,
});

customElements.define('custom-features-card-editor', CustomFeaturesCardEditor);
customElements.define('custom-features-card', CustomFeaturesCard);
window.customCards ||= [];
window.customCards.push({
	type: 'custom-features-card',
	name: 'Custom features card',
	description: 'Headless container/stack for custom features rows.',
	documentationURL: packageInfo.homepage,
});

if (!window.structuredClone) {
	window.structuredClone = (obj) => JSON.parse(JSON.stringify(obj));
}
if (!window.performance) {
	window.performance = window.Date as unknown as Performance;
}
