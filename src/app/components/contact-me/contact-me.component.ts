import { Component } from '@angular/core';

@Component({
    selector: 'app-contact-me',
    templateUrl: './contact-me.component.html',
    styleUrl: './contact-me.component.scss'
})
export class ContactMeComponent {
    protected readonly heading = ['Contact', 'me'];

    protected readonly links = [
        { name: 'Email', href: 'mailto:ahmadzahir88@gmail.com', icon: 'assets/email.png', external: false },
        { name: 'LinkedIn', href: 'https://linkedin.com/in/ahmadzahir88', icon: 'assets/linkedin.png', external: true },
        { name: 'GitHub', href: 'https://github.com/ahmad-zahir88', icon: 'assets/github.png', external: true },
        { name: 'Instagram', href: 'https://instagram.com/ahmadzahir88', icon: 'assets/instagram.png', external: true }
    ];

    // Percentages of the way down; the ones in front pass over the rocket.
    protected readonly clouds = [
        { left: 6, top: 47, width: 17, front: false },
        { left: 82, top: 56, width: 12, front: false },
        { left: 37, top: 67, width: 18, front: true },
        { left: 18, top: 78, width: 11, front: false },
        { left: 74, top: 88, width: 18, front: true },
        { left: -4, top: 97, width: 15, front: false }
    ];
}
